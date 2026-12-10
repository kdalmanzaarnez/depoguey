from rest_framework import serializers

from .models import Product, Stock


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
