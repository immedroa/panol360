import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Eye, Plus, Search, ShieldAlert } from 'lucide-react';
import { StatusTag, type StatusTone } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { Dialog } from '../components/ui/dialog';
import { FieldLabel, Input, Select, Textarea } from '../components/ui/input';
import { ProductImage } from '../components/ui/product-image';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/states';
import { useAppData } from '../context/AppDataContext';
import { getAvailableStock, getInventoryStatus } from '../domain/calculations';
import { formatPEN } from '../lib/utils';
import type { InventoryStatus, Product, ProductCategory, WarehouseName } from '../types/domain';

const CATEGORIES: ProductCategory[] = [
  'Herramientas Eléctricas',
  'Medición y Torque',
  'Soldadura Industrial',
  'Aire Comprimido',
  'Izaje y Carga',
  'Corte y Abrasivos',
];

const WAREHOUSES: WarehouseName[] = ['Lima Ate Central', 'Callao Logístico', 'Arequipa Sur'];

const STATUS_TONES: Record<InventoryStatus, StatusTone> = {
  Óptimo: 'success',
  Bajo: 'warning',
  Crítico: 'error',
  'Sin stock': 'error',
};

const PAGE_SIZE = 7;

export function InventoryPage() {
  const { dataset, isLoading, errorMessage, retryLoad, addProduct, selectedProductId } = useAppData();

  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('Todas');
  const [warehouseFilter, setWarehouseFilter] = useState<string>('Todos');
  const [statusFilter, setStatusFilter] = useState<string>('Todos');
  const [page, setPage] = useState(1);

  const [detailProduct, setDetailProduct] = useState<Product | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  // Form state
  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [category, setCategory] = useState<ProductCategory>('Herramientas Eléctricas');
  const [warehouse, setWarehouse] = useState<WarehouseName>('Lima Ate Central');
  const [unitPricePEN, setUnitPricePEN] = useState('');
  const [minStock, setMinStock] = useState('5');
  const [technicalSummary, setTechnicalSummary] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (selectedProductId) {
      const found = dataset.products.find((p) => p.id === selectedProductId);
      if (found) setDetailProduct(found);
    }
  }, [dataset.products, selectedProductId]);

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return dataset.products.filter((p) => {
      const status = getInventoryStatus(p);
      if (categoryFilter !== 'Todas' && p.category !== categoryFilter) return false;
      if (warehouseFilter !== 'Todos' && p.warehouse !== warehouseFilter) return false;
      if (statusFilter !== 'Todos' && status !== statusFilter) return false;
      if (
        q &&
        !p.sku.toLowerCase().includes(q) &&
        !p.name.toLowerCase().includes(q) &&
        !p.brand.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [categoryFilter, dataset.products, query, statusFilter, warehouseFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedProducts = filteredProducts.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  const inventorySummary = useMemo(() => {
    let totalUnits = 0;
    let totalReserved = 0;
    let critical = 0;
    for (const p of dataset.products) {
      totalUnits += p.physicalStock;
      totalReserved += p.reservedStock;
      const st = getInventoryStatus(p);
      if (st === 'Crítico' || st === 'Sin stock') critical += 1;
    }
    return { totalUnits, totalReserved, totalAvailable: Math.max(0, totalUnits - totalReserved), critical };
  }, [dataset.products]);

  const handleCreateProduct = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanSku = sku.trim().toUpperCase();
    const cleanName = name.trim();
    const cleanBrand = brand.trim();
    const parsedPrice = Number(unitPricePEN);
    const parsedMin = Number(minStock);

    if (!cleanSku || !cleanName || !cleanBrand) {
      setFormError('Completa los campos obligatorios: SKU, nombre y marca.');
      return;
    }
    if (dataset.products.some((p) => p.sku.toUpperCase() === cleanSku)) {
      setFormError(`Ya existe un producto registrado con el SKU ${cleanSku}.`);
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setFormError('Ingresa un precio unitario válido en PEN mayor a 0.');
      return;
    }
    if (!Number.isFinite(parsedMin) || parsedMin < 0) {
      setFormError('El stock mínimo debe ser un número mayor o igual a 0.');
      return;
    }

    // Nota de alcance fase 1: el alta registra el maestro del catálogo; los movimientos críticos
    // de stock físico/kardex se operarán vía servidor/Supabase o integración Odoo en fase 2.
    addProduct({
      sku: cleanSku,
      name: cleanName,
      brand: cleanBrand,
      category,
      unitPricePEN: parsedPrice,
      physicalStock: 0,
      reservedStock: 0,
      minStock: Math.round(parsedMin),
      warehouse,
      unitOfMeasure: 'Unidad',
      leadTimeDays: 3,
      technicalSummary:
        technicalSummary.trim() || 'Registro maestro de catálogo industrial pendiente de ingreso de almacén.',
      specs: {
        Almacén: warehouse,
        Categoría: category,
        Estado: 'Maestro registrado (pendiente recepción)',
      },
    });

    setSku('');
    setName('');
    setBrand('');
    setUnitPricePEN('');
    setMinStock('5');
    setTechnicalSummary('');
    setFormError(null);
    setCreateOpen(false);
    setPage(1);
  };

  const resetFilters = () => {
    setQuery('');
    setCategoryFilter('Todas');
    setWarehouseFilter('Todos');
    setStatusFilter('Todos');
    setPage(1);
  };

  if (errorMessage) {
    return <ErrorState message={errorMessage} onRetry={() => void retryLoad()} />;
  }

  if (isLoading) {
    return <LoadingState rows={7} label="Cargando catálogo e inventario..." />;
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">
            Inventario Industrial
          </h1>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Control de stock físico, reservado, disponible y niveles mínimos por almacén
          </p>
        </div>
        <Button variant="primary" size="sm" onClick={() => setCreateOpen(true)}>
          <Plus className="h-3.5 w-3.5" />
          Nuevo producto
        </Button>
      </div>

      {/* Compact Summary Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card>
          <CardContent className="p-3.5">
            <p className="text-xs text-[#64748B]">SKUs registrados</p>
            <p className="mt-1 font-mono text-xl font-semibold text-[#0F172A] tabular-nums">
              {dataset.products.length}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5">
            <p className="text-xs text-[#64748B]">Stock físico total</p>
            <p className="mt-1 font-mono text-xl font-semibold text-[#0F172A] tabular-nums">
              {inventorySummary.totalUnits} und.
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5">
            <p className="text-xs text-[#64748B]">Disponible para venta</p>
            <p className="mt-1 font-mono text-xl font-semibold text-[#16A34A] tabular-nums">
              {inventorySummary.totalAvailable} und.
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3.5">
            <p className="text-xs text-[#64748B]">Stock crítico / sin stock</p>
            <p className="mt-1 font-mono text-xl font-semibold text-[#DC2626] tabular-nums">
              {inventorySummary.critical} SKUs
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Filters Toolbar */}
      <Card>
        <CardContent className="p-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="relative md:col-span-4">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Buscar por SKU, producto o marca..."
                aria-label="Buscar productos en inventario"
                className="pl-9"
              />
            </div>
            <div className="md:col-span-3">
              <Select
                aria-label="Filtrar por categoría"
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="Todas">Todas las categorías</option>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </div>
            <div className="md:col-span-3">
              <Select
                aria-label="Filtrar por almacén"
                value={warehouseFilter}
                onChange={(e) => {
                  setWarehouseFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="Todos">Todos los almacenes</option>
                {WAREHOUSES.map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </Select>
            </div>
            <div className="md:col-span-2">
              <Select
                aria-label="Filtrar por estado de stock"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="Todos">Todo estado</option>
                <option value="Óptimo">Óptimo</option>
                <option value="Bajo">Bajo</option>
                <option value="Crítico">Crítico</option>
                <option value="Sin stock">Sin stock</option>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Inventory Table */}
      {filteredProducts.length === 0 ? (
        <EmptyState
          title="No se encontraron productos"
          description="Ningún ítem del catálogo coincide con los criterios de búsqueda y filtros aplicados."
          actionLabel="Limpiar filtros"
          onAction={resetFilters}
        />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[#64748B]">
                  <th className="px-4 py-3 font-medium">SKU</th>
                  <th className="px-4 py-3 font-medium">Producto / Marca</th>
                  <th className="px-4 py-3 font-medium">Categoría</th>
                  <th className="px-4 py-3 font-medium">Almacén</th>
                  <th className="px-4 py-3 text-right font-medium">Físico</th>
                  <th className="px-4 py-3 text-right font-medium">Reservado</th>
                  <th className="px-4 py-3 text-right font-medium">Disponible</th>
                  <th className="px-4 py-3 text-right font-medium">Mínimo</th>
                  <th className="px-4 py-3 font-medium">Estado</th>
                  <th className="px-4 py-3 text-right font-medium">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedProducts.map((product) => {
                  const available = getAvailableStock(product);
                  const status = getInventoryStatus(product);
                  return (
                    <tr key={product.id} className="transition-colors hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono font-medium text-[#14283F] whitespace-nowrap">
                        {product.sku}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-[#0F172A]">{product.name}</p>
                        <p className="text-[11px] text-[#64748B]">
                          {product.brand} · {formatPEN(product.unitPricePEN)}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-[#64748B] whitespace-nowrap">{product.category}</td>
                      <td className="px-4 py-3 text-[#64748B] whitespace-nowrap">{product.warehouse}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#0F172A]">
                        {product.physicalStock}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#64748B]">
                        {product.reservedStock}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-[#0F172A]">
                        {available}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#64748B]">
                        {product.minStock}
                      </td>
                      <td className="px-4 py-3">
                        <StatusTag tone={STATUS_TONES[status]}>{status}</StatusTag>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setDetailProduct(product)}
                          aria-label={`Ver detalle de ${product.sku}`}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Ver
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 text-xs text-[#64748B]">
            <span className="tabular-nums">
              Mostrando {(currentPage - 1) * PAGE_SIZE + 1}–
              {Math.min(currentPage * PAGE_SIZE, filteredProducts.length)} de {filteredProducts.length}{' '}
              productos
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={currentPage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Anterior
              </Button>
              <span className="font-mono text-xs text-[#0F172A] tabular-nums">
                Página {currentPage} / {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={currentPage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Siguiente
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* New Product Modal */}
      <Dialog
        open={createOpen}
        onClose={() => {
          setCreateOpen(false);
          setFormError(null);
        }}
        title="Registrar nuevo producto en catálogo"
        description="Alta de ficha maestra industrial. Las operaciones críticas de ajuste de kardex se reservan al backend transaccional."
      >
        <form onSubmit={handleCreateProduct} className="space-y-4">
          {formError && (
            <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#DC2626]">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="prod-sku" required>
                Código SKU
              </FieldLabel>
              <Input
                id="prod-sku"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="Ej. EP-HEL-1250"
              />
            </div>
            <div>
              <FieldLabel htmlFor="prod-brand" required>
                Marca industrial
              </FieldLabel>
              <Input
                id="prod-brand"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="Ej. Bosch Industrial"
              />
            </div>
          </div>

          <div>
            <FieldLabel htmlFor="prod-name" required>
              Nombre técnico del producto
            </FieldLabel>
            <Input
              id="prod-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Taladro Percutor Industrial 13mm 1100W"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="prod-category">Categoría</FieldLabel>
              <Select
                id="prod-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ProductCategory)}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <FieldLabel htmlFor="prod-warehouse">Almacén asignado</FieldLabel>
              <Select
                id="prod-warehouse"
                value={warehouse}
                onChange={(e) => setWarehouse(e.target.value as WarehouseName)}
              >
                {WAREHOUSES.map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="prod-price" required>
                Precio referencial (PEN)
              </FieldLabel>
              <Input
                id="prod-price"
                type="number"
                min="1"
                step="0.01"
                value={unitPricePEN}
                onChange={(e) => setUnitPricePEN(e.target.value)}
                placeholder="1250.00"
              />
            </div>
            <div>
              <FieldLabel htmlFor="prod-min" required>
                Stock mínimo de alerta
              </FieldLabel>
              <Input
                id="prod-min"
                type="number"
                min="0"
                step="1"
                value={minStock}
                onChange={(e) => setMinStock(e.target.value)}
              />
            </div>
          </div>

          <div>
            <FieldLabel htmlFor="prod-summary">Descripción técnica</FieldLabel>
            <Textarea
              id="prod-summary"
              value={technicalSummary}
              onChange={(e) => setTechnicalSummary(e.target.value)}
              placeholder="Especificaciones clave, aplicación industrial y normas."
            />
          </div>

          <div className="flex items-start gap-2 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs text-[#64748B]">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#14283F]" />
            <span>
              En esta primera iteración académica no se ejecutan ajustes directos de stock desde el cliente.
              El producto se crea con stock inicial 0 para ingreso posterior en almacén/ERP.
            </span>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary">
              Registrar producto
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Product Detail Drawer */}
      <Dialog
        open={Boolean(detailProduct)}
        onClose={() => setDetailProduct(null)}
        variant="drawer"
        size="md"
        title={detailProduct ? `${detailProduct.sku} · Detalle de producto` : 'Detalle de producto'}
        description={detailProduct ? `${detailProduct.brand} · ${detailProduct.category}` : undefined}
      >
        {detailProduct && (
          <div className="space-y-5">
            <ProductImage product={detailProduct} className="aspect-[4/3] w-full rounded-md border border-slate-200" />

            <div>
              <div className="flex items-center justify-between gap-2">
                <StatusTag tone={STATUS_TONES[getInventoryStatus(detailProduct)]}>
                  {getInventoryStatus(detailProduct)}
                </StatusTag>
                <span className="font-mono text-base font-semibold text-[#0F172A] tabular-nums">
                  {formatPEN(detailProduct.unitPricePEN)}
                </span>
              </div>
              <h3 className="mt-2 text-base font-semibold text-[#0F172A]">{detailProduct.name}</h3>
              <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
                {detailProduct.technicalSummary}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-md border border-slate-200 bg-slate-50/70 p-3.5 text-xs">
              <div>
                <p className="text-[#64748B]">Stock físico</p>
                <p className="mt-0.5 font-mono text-sm font-semibold text-[#0F172A] tabular-nums">
                  {detailProduct.physicalStock} {detailProduct.unitOfMeasure}
                </p>
              </div>
              <div>
                <p className="text-[#64748B]">Stock reservado</p>
                <p className="mt-0.5 font-mono text-sm font-semibold text-[#0F172A] tabular-nums">
                  {detailProduct.reservedStock}
                </p>
              </div>
              <div>
                <p className="text-[#64748B]">Stock disponible</p>
                <p className="mt-0.5 font-mono text-sm font-semibold text-[#16A34A] tabular-nums">
                  {getAvailableStock(detailProduct)}
                </p>
              </div>
              <div>
                <p className="text-[#64748B]">Stock mínimo</p>
                <p className="mt-0.5 font-mono text-sm font-semibold text-[#0F172A] tabular-nums">
                  {detailProduct.minStock}
                </p>
              </div>
            </div>

            <div>
              <h4 className="mb-2 text-xs font-semibold text-[#0F172A]">Especificaciones técnicas</h4>
              <dl className="divide-y divide-slate-100 rounded-md border border-slate-200 text-xs">
                <div className="flex justify-between gap-4 px-3 py-2">
                  <dt className="text-[#64748B]">Almacén principal</dt>
                  <dd className="font-medium text-[#0F172A]">{detailProduct.warehouse}</dd>
                </div>
                <div className="flex justify-between gap-4 px-3 py-2">
                  <dt className="text-[#64748B]">Tiempo despacho estimado</dt>
                  <dd className="font-medium text-[#0F172A] tabular-nums">
                    {detailProduct.leadTimeDays} día(s) hábiles
                  </dd>
                </div>
                {Object.entries(detailProduct.specs).map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 px-3 py-2">
                    <dt className="text-[#64748B]">{k}</dt>
                    <dd className="font-medium text-[#0F172A] text-right">{v}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <p className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5 text-[11px] text-[#64748B]">
              Movimientos críticos de ingreso, salida o transferencia de inventario deshabilitados en el
              cliente en esta fase académica. Preparado para RPC transaccional en Supabase / Odoo.
            </p>
          </div>
        )}
      </Dialog>
    </div>
  );
}
