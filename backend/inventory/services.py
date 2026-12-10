from dataclasses import dataclass

from django.db import transaction

from .models import Product, Stock


class StockError(Exception):
    """Basisfout voor voorraadregels."""


class InsufficientStockError(StockError):
    """Er is onvoldoende beschikbare of gereserveerde voorraad."""


@dataclass(frozen=True)
class StockAllocationItem:
    """Eén voorraadtoewijzing op een specifiek magazijnvak."""

    stock: Stock
    quantity: int


def _validate_positive_quantity(quantity: int) -> None:
    if quantity <= 0:
        raise ValueError('Aantal moet groter dan 0 zijn.')


class StockService:
    """Beheert alle voorraadmutaties binnen transacties en rijvergrendelingen."""

    @staticmethod
    @transaction.atomic
    def reserve_stock(product: Product, quantity: int) -> list[StockAllocationItem]:
        """Reserveert voorraad voor één product over vakken op volgorde van vakcode."""
        _validate_positive_quantity(quantity)
        if not product.is_active:
            raise StockError(f'Product {product.sku} is inactief en kan niet worden gereserveerd.')

        # Vergrendel voorraadrijen altijd op primaire sleutel tegen deadlocks,
        # en sorteer daarna in Python op vakcode voor de toewijzingsvolgorde.
        stock_rows = list(
            Stock.objects.select_for_update(of=('self',))
            .select_related('location')
            .filter(product=product)
            .order_by('pk')
        )
        stock_rows.sort(key=lambda row: row.location.code)

        remaining = quantity
        allocations: list[StockAllocationItem] = []

        for stock in stock_rows:
            if remaining == 0:
                break
            take = min(stock.available, remaining)
            if take == 0:
                continue
            allocations.append(StockAllocationItem(stock=stock, quantity=take))
            remaining -= take

        if remaining > 0:
            available = quantity - remaining
            raise InsufficientStockError(
                f'Onvoldoende voorraad voor {product.sku}: gevraagd {quantity}, beschikbaar {available}.'
            )

        for item in allocations:
            item.stock.reserved += item.quantity
            item.stock.save(update_fields=['reserved'])

        return allocations
