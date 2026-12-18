from rest_framework import serializers

from .models import Location, Product, Stock, StockMovement


class ProductFilterSerializer(serializers.Serializer):
    category = serializers.ChoiceField(choices=Product.Category.choices, required=False)
    active = serializers.BooleanField(source='is_active', required=False)


class ProductListSerializer(serializers.ModelSerializer):
    available = serializers.IntegerField(read_only=True)

    class Meta:
        model = Product
        fields = ['id', 'sku', 'name', 'category', 'is_active', 'available']


class StockSerializer(serializers.ModelSerializer):
    location_code = serializers.CharField(source='location.code', read_only=True)
    available = serializers.IntegerField(read_only=True)

    class Meta:
        model = Stock
        fields = ['location_code', 'on_hand', 'reserved', 'available']


class ProductDetailSerializer(ProductListSerializer):
    stock = StockSerializer(many=True, read_only=True)
    available = serializers.SerializerMethodField()

    class Meta(ProductListSerializer.Meta):
        fields = ProductListSerializer.Meta.fields + [
            'description', 'compatibility', 'price', 'min_stock', 'stock',
        ]

    def get_available(self, product):
        return sum(row.available for row in product.stock.all())


class ProductWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = Product
        fields = [
            'sku', 'name', 'category', 'description',
            'compatibility', 'price', 'is_active', 'min_stock',
        ]
        # Eigen case-insensitive SKU-controle geeft altijd een duidelijke Nederlandse foutmelding.
        extra_kwargs = {'sku': {'validators': []}}

    def validate_sku(self, value):
        sku = value.strip()
        if not sku:
            raise serializers.ValidationError('SKU mag niet leeg zijn.')
        queryset = Product.objects.filter(sku__iexact=sku)
        if self.instance is not None:
            queryset = queryset.exclude(pk=self.instance.pk)
        if queryset.exists():
            raise serializers.ValidationError('Er bestaat al een product met deze SKU.')
        return sku

    def validate_name(self, value):
        name = value.strip()
        if not name:
            raise serializers.ValidationError('Naam mag niet leeg zijn.')
        return name


class LocationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Location
        fields = ['code', 'description']


class ReceiveSerializer(serializers.Serializer):
    """Invoer voor ontvangen; het vak gaat op vakcode."""

    product = serializers.PrimaryKeyRelatedField(queryset=Product.objects.all())
    to_location = serializers.SlugRelatedField(slug_field='code', queryset=Location.objects.all())
    # De bovengrens vangt typefouten op, zoals een gescande barcode in het aantalveld.
    quantity = serializers.IntegerField(min_value=1, max_value=100_000)
    delivery_reference = serializers.CharField(max_length=100, required=False, allow_blank=True, default='')


class StockActionSerializer(serializers.Serializer):
    """Gedeelde invoer voor afboeken en verplaatsen; vakken gaan op vakcode."""

    product = serializers.PrimaryKeyRelatedField(queryset=Product.objects.all())
    from_location = serializers.SlugRelatedField(slug_field='code', queryset=Location.objects.all())
    quantity = serializers.IntegerField(min_value=1)


class WriteOffSerializer(StockActionSerializer):
    reason = serializers.CharField(
        max_length=200,
        error_messages={
            'required': 'Een reden is verplicht bij afboeken.',
            'blank': 'Een reden is verplicht bij afboeken.',
        },
    )


class TransferSerializer(StockActionSerializer):
    to_location = serializers.SlugRelatedField(slug_field='code', queryset=Location.objects.all())
    reason = serializers.CharField(max_length=200, required=False, allow_blank=True, default='')

    def validate(self, data):
        if data['from_location'] == data['to_location']:
            raise serializers.ValidationError({'to_location': 'Kies een ander vak om naartoe te verplaatsen.'})
        return data


class StockMovementSerializer(serializers.ModelSerializer):
    from_location = serializers.SlugRelatedField(slug_field='code', read_only=True)
    to_location = serializers.SlugRelatedField(slug_field='code', read_only=True)
    performed_by = serializers.CharField(source='performed_by.username', read_only=True)

    class Meta:
        model = StockMovement
        fields = [
            'id', 'type', 'product', 'from_location', 'to_location',
            'quantity', 'reason', 'delivery_reference', 'performed_by', 'created_at',
        ]
