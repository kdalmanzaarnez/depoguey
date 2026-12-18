from django.db.models import F, Prefetch, Sum
from rest_framework import status
from rest_framework.filters import SearchFilter
from rest_framework.generics import GenericAPIView, ListAPIView, ListCreateAPIView, RetrieveUpdateDestroyAPIView
from rest_framework.permissions import SAFE_METHODS
from rest_framework.response import Response

from accounts.permissions import HasWmsRole, IsAdminRole

from .models import Location, Product, Stock
from .serializers import (
    LocationSerializer,
    ProductDetailSerializer,
    ProductFilterSerializer,
    ProductListSerializer,
    ProductWriteSerializer,
    ReceiveSerializer,
    StockMovementSerializer,
    TransferSerializer,
    WriteOffSerializer,
)
from .services import InsufficientStockError, StockError, StockService, delete_or_deactivate_product


class ProductPermissionMixin:
    def get_permissions(self):
        if self.request.method in SAFE_METHODS:
            return [HasWmsRole()]
        return [IsAdminRole()]


class ProductListView(ProductPermissionMixin, ListCreateAPIView):
    filter_backends = [SearchFilter]
    search_fields = ['name', 'sku']
    queryset = Product.objects.annotate(
        available=Sum(F('stock__on_hand') - F('stock__reserved'), default=0),
    ).order_by('sku')

    def get_serializer_class(self):
        if self.request.method in SAFE_METHODS:
            return ProductListSerializer
        return ProductWriteSerializer

    def get_queryset(self):
        params = {key: value for key, value in self.request.query_params.items() if value != ''}
        filters = ProductFilterSerializer(data=params)
        filters.is_valid(raise_exception=True)
        return super().get_queryset().filter(**filters.validated_data)

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        product = serializer.save()
        return Response(ProductDetailSerializer(product).data, status=status.HTTP_201_CREATED)


class ProductDetailView(ProductPermissionMixin, RetrieveUpdateDestroyAPIView):
    queryset = Product.objects.prefetch_related(
        Prefetch('stock', queryset=Stock.objects.select_related('location').order_by('location__code')),
    )

    def get_serializer_class(self):
        if self.request.method in SAFE_METHODS:
            return ProductDetailSerializer
        return ProductWriteSerializer

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop('partial', False)
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        product = serializer.save()
        return Response(ProductDetailSerializer(product).data)

    def destroy(self, request, *args, **kwargs):
        product = self.get_object()
        if delete_or_deactivate_product(product):
            return Response(status=status.HTTP_204_NO_CONTENT)
        data = ProductDetailSerializer(product).data
        data['detail'] = 'Product heeft voorraad of historie en is daarom gedeactiveerd.'
        return Response(data, status=status.HTTP_200_OK)


class LocationListView(ListAPIView):
    """Alle vakken, zodat een admin een doelvak kan kiezen."""

    permission_classes = [IsAdminRole]
    serializer_class = LocationSerializer
    queryset = Location.objects.order_by('code')


class StockActionView(GenericAPIView):
    """Basis voor voorraadacties: alleen voor admins, met fouten als HTTP-status."""

    permission_classes = [IsAdminRole]

    def perform_action(self, data, user):
        raise NotImplementedError

    def post(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            movement = self.perform_action(serializer.validated_data, request.user)
        except InsufficientStockError as error:
            return Response({'detail': str(error)}, status=status.HTTP_409_CONFLICT)
        except StockError as error:
            return Response({'detail': str(error)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(StockMovementSerializer(movement).data, status=status.HTTP_201_CREATED)


class ReceiveView(StockActionView):
    serializer_class = ReceiveSerializer

    def perform_action(self, data, user):
        return StockService.receive(
            data['product'], data['to_location'], data['quantity'], user, data['delivery_reference'],
        )


class WriteOffView(StockActionView):
    serializer_class = WriteOffSerializer

    def perform_action(self, data, user):
        return StockService.write_off(
            data['product'], data['from_location'], data['quantity'], data['reason'], user,
        )


class TransferView(StockActionView):
    serializer_class = TransferSerializer

    def perform_action(self, data, user):
        return StockService.transfer(
            data['product'], data['from_location'], data['to_location'], data['quantity'], user, data['reason'],
        )
