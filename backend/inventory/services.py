from collections import defaultdict
from collections.abc import Sequence
from dataclasses import dataclass

from django.db import transaction
from django.db.models import ProtectedError

from .models import Location, Product, Stock, StockMovement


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


def delete_or_deactivate_product(product: Product) -> bool:
    """Verwijdert een product zonder voorraad of historie; deactiveert anders.

    Geeft True terug als het product is verwijderd, en False als het is gedeactiveerd.
    """
    try:
        with transaction.atomic():
            product.delete()
        return True
    except ProtectedError:
        if product.is_active:
            product.is_active = False
            product.save(update_fields=['is_active'])
        return False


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

    @staticmethod
    @transaction.atomic
    def release_stock(allocations: Sequence[StockAllocationItem]) -> None:
        """Geeft gereserveerde voorraad weer vrij op de oorspronkelijke magazijnvakken."""
        StockService._take_reserved(allocations, ship=False)

    @staticmethod
    @transaction.atomic
    def ship_stock(allocations: Sequence[StockAllocationItem]) -> None:
        """Verzendt gereserveerde voorraad: fysiek en gereserveerd dalen samen per vak."""
        StockService._take_reserved(allocations, ship=True)

    @staticmethod
    @transaction.atomic
    def receive(
        product: Product, location: Location, quantity: int, user, delivery_reference: str = '',
    ) -> StockMovement:
        """Boekt ontvangen voorraad bij op één vak; gereserveerd blijft gelijk."""
        _validate_positive_quantity(quantity)

        StockService._lock_locations(location)
        # Het vak heeft misschien nog geen rij voor dit product.
        Stock.objects.get_or_create(product=product, location=location)
        stock = Stock.objects.select_for_update().get(product=product, location=location)

        stock.on_hand += quantity
        stock.save(update_fields=['on_hand'])
        return StockMovement.objects.create(
            type=StockMovement.Type.RECEIVE,
            product=product,
            to_location=location,
            quantity=quantity,
            delivery_reference=delivery_reference.strip(),
            performed_by=user,
        )

    @staticmethod
    @transaction.atomic
    def write_off(product: Product, location: Location, quantity: int, reason: str, user) -> StockMovement:
        """Boekt beschikbare voorraad af uit één vak; een reden is verplicht."""
        _validate_positive_quantity(quantity)
        reason = reason.strip()
        if not reason:
            raise StockError('Een reden is verplicht bij afboeken.')

        StockService._lock_locations(location)
        stock = Stock.objects.select_for_update().filter(product=product, location=location).first()
        StockService._check_available(stock, product, location, quantity)

        stock.on_hand -= quantity
        stock.save(update_fields=['on_hand'])
        return StockMovement.objects.create(
            type=StockMovement.Type.WRITE_OFF,
            product=product,
            from_location=location,
            quantity=quantity,
            reason=reason,
            performed_by=user,
        )

    @staticmethod
    @transaction.atomic
    def transfer(
        product: Product, from_location: Location, to_location: Location, quantity: int, user, reason: str = '',
    ) -> StockMovement:
        """Verplaatst beschikbare voorraad naar een ander vak; het totaal blijft gelijk."""
        _validate_positive_quantity(quantity)
        if from_location == to_location:
            raise StockError('Kies een ander vak om naartoe te verplaatsen.')

        StockService._lock_locations(from_location, to_location)
        # Het doelvak heeft misschien nog geen rij voor dit product.
        Stock.objects.get_or_create(product=product, location=to_location)
        # Vergrendel beide rijen op primaire sleutel, net als bij reserveren.
        rows = {
            stock.location_id: stock
            for stock in Stock.objects.select_for_update()
            .filter(product=product, location__in=[from_location, to_location])
            .order_by('pk')
        }
        source = rows.get(from_location.pk)
        StockService._check_available(source, product, from_location, quantity)
        target = rows[to_location.pk]

        source.on_hand -= quantity
        target.on_hand += quantity
        source.save(update_fields=['on_hand'])
        target.save(update_fields=['on_hand'])
        return StockMovement.objects.create(
            type=StockMovement.Type.TRANSFER,
            product=product,
            from_location=from_location,
            to_location=to_location,
            quantity=quantity,
            reason=reason.strip(),
            performed_by=user,
        )

    @staticmethod
    def _lock_locations(*locations: Location) -> None:
        """Vergrendelt eerst de vakken, zodat twee admins niet tegelijk dezelfde voorraadrij aanmaken."""
        list(
            Location.objects.select_for_update()
            .filter(pk__in=[location.pk for location in locations])
            .order_by('pk')
        )

    @staticmethod
    def _check_available(stock: Stock | None, product: Product, location: Location, quantity: int) -> None:
        available = stock.available if stock else 0
        if available < quantity:
            raise InsufficientStockError(
                f'Onvoldoende voorraad voor {product.sku} in vak {location.code}: '
                f'gevraagd {quantity}, beschikbaar {available}.'
            )

    @staticmethod
    def _take_reserved(allocations: Sequence[StockAllocationItem], ship: bool) -> None:
        if not allocations:
            return

        release_per_stock: dict[int, int] = defaultdict(int)
        for item in allocations:
            _validate_positive_quantity(item.quantity)
            release_per_stock[item.stock.pk] += item.quantity

        stock_ids = sorted(release_per_stock)
        locked_rows = {
            stock.pk: stock
            for stock in Stock.objects.select_for_update()
            .filter(pk__in=stock_ids)
            .order_by('pk')
        }

        if len(locked_rows) != len(stock_ids):
            raise StockError('Een of meer voorraadrijen bestaan niet meer.')

        for stock_id in stock_ids:
            stock = locked_rows[stock_id]
            quantity = release_per_stock[stock_id]
            if stock.reserved < quantity:
                raise InsufficientStockError(
                    f'Kan niet meer vrijgeven dan gereserveerd op voorraadrij {stock_id}: '
                    f'gevraagd {quantity}, gereserveerd {stock.reserved}.'
                )

        for stock_id in stock_ids:
            stock = locked_rows[stock_id]
            stock.reserved -= release_per_stock[stock_id]
            if ship:
                stock.on_hand -= release_per_stock[stock_id]
            stock.save(update_fields=['reserved', 'on_hand'] if ship else ['reserved'])
