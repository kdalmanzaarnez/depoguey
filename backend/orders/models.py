from decimal import Decimal

from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models

from customers.models import Customer
from inventory.models import Product, Stock


class Order(models.Model):

    class Status(models.TextChoices):
        NEW = 'new', 'Nieuw'
        PROCESSING = 'processing', 'In verwerking'
        SHIPPED = 'shipped', 'Verzonden'
        CANCELLED = 'cancelled', 'Geannuleerd'

    # Leeg tot de order een id heeft; OrderService vult het in dezelfde transactie (ORD-00001).
    order_number = models.CharField(max_length=20, unique=True, null=True, blank=True)
    customer = models.ForeignKey(Customer, on_delete=models.PROTECT, related_name='orders')
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='orders')
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.NEW)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at', '-id']

    def __str__(self):
        return self.order_number or f'Order {self.pk}'


class OrderLine(models.Model):
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name='lines')
    product = models.ForeignKey(Product, on_delete=models.PROTECT, related_name='order_lines')
    quantity = models.PositiveIntegerField(validators=[MinValueValidator(1)])
    # Prijs op het moment van bestellen, zodat een prijswijziging oude orders niet verandert.
    unit_price = models.DecimalField(max_digits=10, decimal_places=2, validators=[MinValueValidator(Decimal('0.00'))])

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=['order', 'product'], name='orderline_unique_order_product'),
        ]


class StockAllocation(models.Model):
    """Welk vak levert hoeveel stuks voor een orderregel."""

    order_line = models.ForeignKey(OrderLine, on_delete=models.CASCADE, related_name='allocations')
    stock = models.ForeignKey(Stock, on_delete=models.PROTECT, related_name='allocations')
    quantity = models.PositiveIntegerField(validators=[MinValueValidator(1)])

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=['order_line', 'stock'], name='allocation_unique_line_stock'),
        ]
