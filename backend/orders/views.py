from rest_framework import serializers, status
from rest_framework.filters import SearchFilter
from rest_framework.generics import ListCreateAPIView, RetrieveAPIView
from rest_framework.response import Response

from accounts.permissions import HasWmsRole
from inventory.services import InsufficientStockError, StockError

from .models import Order
from .serializers import OrderCreateSerializer, OrderListSerializer, OrderSerializer
from .services import OrderService


class OrderFilterSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=Order.Status.choices, required=False)


class OrderListView(ListCreateAPIView):
    permission_classes = [HasWmsRole]
    serializer_class = OrderListSerializer
    # US-06: zoeken op ordernummer of klantnaam, filteren op status.
    filter_backends = [SearchFilter]
    search_fields = ['order_number', 'customer__name']

    def get_queryset(self):
        params = {key: value for key, value in self.request.query_params.items() if value != ''}
        filters = OrderFilterSerializer(data=params)
        filters.is_valid(raise_exception=True)
        return Order.objects.select_related('customer').filter(**filters.validated_data)

    def create(self, request, *args, **kwargs):
        serializer = OrderCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        lines = [(line['product'], line['quantity']) for line in data['lines']]
        try:
            order = OrderService.create_order(data['customer'], request.user, lines)
        except InsufficientStockError as error:
            return Response({'detail': str(error)}, status=status.HTTP_409_CONFLICT)
        except StockError as error:
            # Bijvoorbeeld een inactief product.
            return Response({'detail': str(error)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(OrderSerializer(order).data, status=status.HTTP_201_CREATED)


class OrderDetailView(RetrieveAPIView):
    permission_classes = [HasWmsRole]
    serializer_class = OrderSerializer
    queryset = Order.objects.select_related('customer').prefetch_related('lines__product')
