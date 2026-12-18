"""
URL configuration for config project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/5.2/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""
from django.contrib import admin
from django.urls import include, path

from accounts.views import AccountDetailView, AccountListView
from inventory.views import LocationListView, ReceiveView, TransferView, WriteOffView
from orders.views import DashboardView, SalesReportView

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/auth/', include('accounts.urls')),
    path('api/settings/users/', AccountListView.as_view(), name='account-list'),
    path('api/settings/users/<int:pk>/', AccountDetailView.as_view(), name='account-detail'),
    path('api/products/', include('inventory.urls')),
    path('api/locations/', LocationListView.as_view(), name='location-list'),
    path('api/stock/receive/', ReceiveView.as_view(), name='stock-receive'),
    path('api/stock/write-off/', WriteOffView.as_view(), name='stock-write-off'),
    path('api/stock/transfer/', TransferView.as_view(), name='stock-transfer'),
    path('api/customers/', include('customers.urls')),
    path('api/orders/', include('orders.urls')),
    path('api/dashboard/', DashboardView.as_view(), name='dashboard'),
    path('api/reports/sales/', SalesReportView.as_view(), name='sales-report'),
]
