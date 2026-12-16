from django.urls import path

from .views import OrderDetailView, OrderListView, OrderStatusView

urlpatterns = [
    path('', OrderListView.as_view(), name='order-list'),
    path('<int:pk>/', OrderDetailView.as_view(), name='order-detail'),
    path('<int:pk>/status/', OrderStatusView.as_view(), name='order-status'),
]
