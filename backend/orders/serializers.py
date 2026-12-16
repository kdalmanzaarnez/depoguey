from rest_framework import serializers

from customers.models import Customer
from inventory.models import Product

from .models import Order, OrderLine


class OrderLineInputSerializer(serializers.Serializer):
    product = serializers.PrimaryKeyRelatedField(queryset=Product.objects.all())
    quantity = serializers.IntegerField(min_value=1)


class OrderLinesSerializer(serializers.Serializer):
    lines = OrderLineInputSerializer(many=True)

    def validate_lines(self, lines):
        # Hier i.p.v. allow_empty=False, zodat de fout plat is: {"lines": ["..."]}.
        if not lines:
            raise serializers.ValidationError('Voeg minstens één product toe.')
        product_ids = [line['product'].pk for line in lines]
        if len(product_ids) != len(set(product_ids)):
            raise serializers.ValidationError('Elk product mag maar één keer in de order staan.')
        return lines


class OrderCreateSerializer(OrderLinesSerializer):
    customer = serializers.PrimaryKeyRelatedField(queryset=Customer.objects.all())


class OrderStatusSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=Order.Status.choices)


class OrderLineSerializer(serializers.ModelSerializer):
    product_sku = serializers.CharField(source='product.sku', read_only=True)
    product_name = serializers.CharField(source='product.name', read_only=True)

    class Meta:
        model = OrderLine
        fields = ['product', 'product_sku', 'product_name', 'quantity', 'unit_price']


class OrderListSerializer(serializers.ModelSerializer):
    customer_name = serializers.CharField(source='customer.name', read_only=True)

    class Meta:
        model = Order
        fields = ['id', 'order_number', 'customer', 'customer_name', 'status', 'created_at']


class OrderSerializer(OrderListSerializer):
    lines = OrderLineSerializer(many=True, read_only=True)

    class Meta(OrderListSerializer.Meta):
        fields = OrderListSerializer.Meta.fields + ['lines']
