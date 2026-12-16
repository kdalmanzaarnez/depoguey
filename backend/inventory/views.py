from django.db.models import F, Prefetch, Sum
from rest_framework import status
from rest_framework.filters import SearchFilter
from rest_framework.generics import ListCreateAPIView, RetrieveUpdateDestroyAPIView
from rest_framework.permissions import SAFE_METHODS
from rest_framework.response import Response

from accounts.permissions import HasWmsRole, IsAdminRole

from .models import Product, Stock
from .serializers import (
    ProductDetailSerializer,
    ProductFilterSerializer,
    ProductListSerializer,
    ProductWriteSerializer,
)
from .services import delete_or_deactivate_product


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
