from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import HasWmsRole
from inventory.services import InsufficientStockError, StockError

from .serializers import OrderCreateSerializer, OrderSerializer
from .services import OrderService


class OrderListView(APIView):
    # shortcut: alleen aanmaken (US-07); de orderlijst (GET) komt met US-06.
    permission_classes = [HasWmsRole]

    def post(self, request):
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
