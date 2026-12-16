from django.db import transaction

from inventory.services import StockService

from .models import Order, OrderLine, StockAllocation


class OrderService:

    @staticmethod
    @transaction.atomic
    def create_order(customer, created_by, lines) -> Order:
        """Slaat een order op en reserveert de voorraad per vak.

        `lines` is een lijst van (product, aantal). Geeft StockService een fout
        (tekort of inactief product), dan rolt de hele transactie terug: geen order,
        geen regels en geen reserveringen.
        """
        order = Order.objects.create(customer=customer, created_by=created_by)
        order.order_number = f'ORD-{order.pk:05d}'
        order.save(update_fields=['order_number'])

        # Vaste volgorde op product-id, zodat gelijktijdige orders de voorraadrijen
        # in dezelfde volgorde vergrendelen en elkaar niet blokkeren (deadlock).
        for product, quantity in sorted(lines, key=lambda line: line[0].pk):
            line = OrderLine.objects.create(order=order, product=product, quantity=quantity, unit_price=product.price)
            StockAllocation.objects.bulk_create(
                StockAllocation(order_line=line, stock=item.stock, quantity=item.quantity)
                for item in StockService.reserve_stock(product, quantity)
            )
        return order
