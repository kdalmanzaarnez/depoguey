from decimal import Decimal

from django.core.validators import MinValueValidator
from django.db import models


class Customer(models.Model):

    class Type(models.TextChoices):
        CONSUMER = 'consumer', 'Consument'
        BUSINESS = 'business', 'Zakelijk'

    type = models.CharField(max_length=20, choices=Type.choices)
    name = models.CharField(max_length=120)
    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=30, blank=True)
    address = models.CharField(max_length=200, blank=True)
    # Gevoelig veld: alleen een admin ziet en wijzigt dit (US-11)
    credit_limit = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=Decimal('0.00'),
        validators=[MinValueValidator(Decimal('0.00'))],
    )

    class Meta:
        ordering = ['name']

    def __str__(self):
        return self.name
