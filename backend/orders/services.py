from django.db import transaction

from inventory.services import StockAllocationItem, StockService

from .models import Order, OrderLine, StockAllocation

EDITABLE = {Order.Status.NEW, Order.Status.PROCESSING}
# Toegestane statusovergangen (US-08, US-09). Verzonden en Geannuleerd zijn eindstatussen.
TRANSITIONS = {
    Order.Status.NEW: {Order.Status.PROCESSING, Order.Status.CANCELLED},
    Order.Status.PROCESSING: {Order.Status.SHIPPED, Order.Status.CANCELLED},
}


class OrderStateError(Exception):
    """De order staat in een status die deze actie niet toestaat."""


def _allocation_items(order):
    return [
        StockAllocationItem(stock=allocation.stock, quantity=allocation.quantity)
        for allocation in StockAllocation.objects.select_related('stock').filter(order_line__order=order)
    ]


def _add_lines(order, lines, prices=None):
    """Maakt orderregels aan en reserveert de voorraad per vak."""
    prices = prices or {}
    # Vaste volgorde op product-id, zodat gelijktijdige orders de voorraadrijen
    # in dezelfde volgorde vergrendelen en elkaar niet blokkeren (deadlock).
    for product, quantity in sorted(lines, key=lambda line: line[0].pk):
        line = OrderLine.objects.create(
            order=order, product=product, quantity=quantity, unit_price=prices.get(product.pk, product.price),
        )
        StockAllocation.objects.bulk_create(
            StockAllocation(order_line=line, stock=item.stock, quantity=item.quantity)
            for item in StockService.reserve_stock(product, quantity)
        )


def _lock(order) -> Order:
    # Vergrendel de orderrij, zodat een gelijktijdige tweede actie de nieuwe status ziet.
    return Order.objects.select_for_update().get(pk=order.pk)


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
        _add_lines(order, lines)
        return order

    @staticmethod
    @transaction.atomic
    def update_lines(order, lines) -> Order:
        """Vervangt de orderregels; de reservering verandert mee (US-08).

        Eerst komt de oude reservering vrij, daarna wordt de nieuwe gereserveerd.
        Bij een tekort rolt alles terug en blijft de oude order staan.
        Bestaande producten houden hun oorspronkelijke prijs.
        """
        order = _lock(order)
        if order.status not in EDITABLE:
            raise OrderStateError(f'Een order met status {order.get_status_display()} kan niet meer worden aangepast.')

        # shortcut: alle regels worden opnieuw gereserveerd, dus een product dat inmiddels inactief is
        # blokkeert de aanpassing. Upgrade naar alleen-het-verschil als dat in de praktijk voorkomt.
        prices = dict(order.lines.values_list('product_id', 'unit_price'))
        StockService.release_stock(_allocation_items(order))
        order.lines.all().delete()
        _add_lines(order, lines, prices)
        order.save(update_fields=['updated_at'])
        return order

    @staticmethod
    @transaction.atomic
    def change_status(order, new_status) -> Order:
        """Zet de order een stap verder. Verzenden haalt de voorraad precies één keer af,
        annuleren geeft de reservering precies één keer vrij (US-09)."""
        order = _lock(order)
        if new_status == order.status == Order.Status.CANCELLED:
            return order  # Herhaalde annulering: niets meer vrij te geven.
        if new_status not in TRANSITIONS.get(order.status, set()):
            raise OrderStateError(
                f'Van {order.get_status_display()} naar {Order.Status(new_status).label} is niet toegestaan.'
            )
        if new_status == Order.Status.SHIPPED:
            # Allocaties blijven bewaard als historie: welk vak leverde hoeveel.
            StockService.ship_stock(_allocation_items(order))
        elif new_status == Order.Status.CANCELLED:
            StockService.release_stock(_allocation_items(order))
        order.status = new_status
        order.save(update_fields=['status', 'updated_at'])
        return order
