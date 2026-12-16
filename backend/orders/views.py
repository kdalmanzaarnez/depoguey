from rest_framework import serializers, status
from rest_framework.filters import SearchFilter
from rest_framework.generics import GenericAPIView, ListCreateAPIView, RetrieveAPIView
from rest_framework.permissions import SAFE_METHODS
from rest_framework.response import Response

from accounts.permissions import HasWmsRole, IsAdminRole
from inventory.services import InsufficientStockError, StockError

from .models import Order
from .serializers import (
    OrderCreateSerializer,
    OrderLinesSerializer,
    OrderListSerializer,
    OrderSerializer,
    OrderStatusSerializer,
)
from .services import OrderService, OrderStateError


class OrderFilterSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=Order.Status.choices, required=False)


def lines_of(data):
    return [(line['product'], line['quantity']) for line in data['lines']]


def run_order_action(action, success_status=status.HTTP_200_OK):
    """Voert een OrderService-actie uit en vertaalt de fouten naar HTTP-statussen."""
    try:
        order = action()
    except InsufficientStockError as error:
        return Response({'detail': str(error)}, status=status.HTTP_409_CONFLICT)
    except (StockError, OrderStateError) as error:
        # Bijvoorbeeld een inactief product of een verboden statusovergang.
        return Response({'detail': str(error)}, status=status.HTTP_400_BAD_REQUEST)
    return Response(OrderSerializer(order).data, status=success_status)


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
        return run_order_action(
            lambda: OrderService.create_order(data['customer'], request.user, lines_of(data)), status.HTTP_201_CREATED,
        )


class OrderDetailView(RetrieveAPIView):
    serializer_class = OrderSerializer
    queryset = Order.objects.select_related('customer').prefetch_related('lines__product')

    def get_permissions(self):
        # Iedereen met een rol mag kijken; alleen een admin mag aanpassen (US-08).
        return [HasWmsRole()] if self.request.method in SAFE_METHODS else [IsAdminRole()]

    def patch(self, request, *args, **kwargs):
        order = self.get_object()
        serializer = OrderLinesSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return run_order_action(lambda: OrderService.update_lines(order, lines_of(serializer.validated_data)))


class OrderStatusView(GenericAPIView):
    permission_classes = [IsAdminRole]
    queryset = Order.objects.all()

    def post(self, request, *args, **kwargs):
        order = self.get_object()
        serializer = OrderStatusSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return run_order_action(lambda: OrderService.change_status(order, serializer.validated_data['status']))
