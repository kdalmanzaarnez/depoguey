from dataclasses import dataclass

from .models import Stock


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
