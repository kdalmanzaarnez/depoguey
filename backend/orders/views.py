from datetime import datetime, time, timedelta

from django.db.models import Count, F, Sum
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.filters import SearchFilter
from rest_framework.generics import GenericAPIView, ListCreateAPIView, RetrieveAPIView
from rest_framework.permissions import SAFE_METHODS
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import HasWmsRole, IsAdminRole
from inventory.models import Product
from inventory.services import InsufficientStockError, StockError

from .models import Order, OrderLine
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


class DashboardView(APIView):
    """US-12/13/14: recente orders, het populairste product en meldingen in één verzoek."""

    permission_classes = [HasWmsRole]
    LIMIT = 5
    DAYS = 7

    def get(self, request):
        orders = Order.objects.select_related('customer')
        new_orders = orders.filter(status=Order.Status.NEW)

        # US-13: in hoeveel afzonderlijke orders een product voorkomt; geannuleerde tellen niet mee.
        popular = (
            OrderLine.objects.exclude(order__status=Order.Status.CANCELLED)
            .values('product', sku=F('product__sku'), name=F('product__name'))
            .annotate(order_count=Count('order', distinct=True))
            .order_by('-order_count', 'sku')
            .first()
        )
        if popular:
            popular['id'] = popular.pop('product')

        # Lage voorraad: beschikbaar (fysiek min gereserveerd) op of onder de minimumvoorraad.
        low_stock = (
            Product.objects.filter(is_active=True)
            .annotate(available=Sum(F('stock__on_hand') - F('stock__reserved'), default=0))
            .filter(available__lte=F('min_stock'))
            .order_by('available', 'sku')
        )

        # Grafieken: aantal orders per status en per dag (laatste 7 dagen, lokale tijd).
        status_counts = dict(Order.objects.order_by().values_list('status').annotate(n=Count('id')))
        today = timezone.localdate()
        days = [today - timedelta(days=offset) for offset in range(self.DAYS - 1, -1, -1)]
        per_day = dict.fromkeys(days, 0)
        start = timezone.make_aware(datetime.combine(days[0], time.min))
        for created_at in Order.objects.filter(created_at__gte=start).values_list('created_at', flat=True):
            per_day[timezone.localtime(created_at).date()] += 1

        return Response({
            'status_counts': [
                {'status': value, 'label': label, 'count': status_counts.get(value, 0)}
                for value, label in Order.Status.choices
            ],
            'orders_per_day': [{'date': day.isoformat(), 'count': count} for day, count in per_day.items()],
            'recent_orders': OrderListSerializer(orders[:self.LIMIT], many=True).data,
            'popular_product': popular,
            'new_orders': {
                'count': new_orders.count(),
                'items': OrderListSerializer(new_orders[:self.LIMIT], many=True).data,
            },
            'low_stock': {
                'count': low_stock.count(),
                'items': list(low_stock.values('id', 'sku', 'name', 'available', 'min_stock')[:self.LIMIT]),
            },
        })


class SalesReportView(APIView):
    """US-15: de vijf producten met de meeste verkochte stuks, alleen uit verzonden orders."""

    permission_classes = [IsAdminRole]
    LIMIT = 5

    def get(self, request):
        products = (
            OrderLine.objects.filter(order__status=Order.Status.SHIPPED)
            .values('product', sku=F('product__sku'), name=F('product__name'))
            .annotate(units_sold=Sum('quantity'))
            .order_by('-units_sold', 'sku')[:self.LIMIT]
        )
        # 'id' kan geen alias zijn: dat botst met OrderLine.id.
        return Response({'products': [{'id': p.pop('product'), **p} for p in products]})
