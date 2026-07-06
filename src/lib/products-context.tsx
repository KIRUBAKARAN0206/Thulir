import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { products as initialProducts, type Product } from "./products-data";

type ProductsCtx = {
  products: Product[];
  addProduct: (product: Omit<Product, "id">) => void;
  updateProduct: (id: string, product: Partial<Omit<Product, "id">>) => void;
  deleteProduct: (id: string) => void;
};

const Ctx = createContext<ProductsCtx | null>(null);
const KEY = "thulir_products_v1";

export function ProductsProvider({ children }: { children: ReactNode }) {
  const [products, setProducts] = useState<Product[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = typeof window !== "undefined" ? localStorage.getItem(KEY) : null;
      if (raw) {
        setProducts(JSON.parse(raw));
      } else {
        setProducts(initialProducts);
      }
    } catch {
      setProducts(initialProducts);
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(products));
    } catch { /* ignore */ }
  }, [products, hydrated]);

  const value = useMemo<ProductsCtx>(() => ({
    products,
    addProduct: (product) => {
      setProducts((prev) => [
        ...prev,
        {
          ...product,
          id: Math.random().toString(36).substring(2, 9),
        },
      ]);
    },
    updateProduct: (id, updatedFields) => {
      setProducts((prev) =>
        prev.map((p) => (p.id === id ? { ...p, ...updatedFields } : p))
      );
    },
    deleteProduct: (id) => {
      setProducts((prev) => prev.filter((p) => p.id !== id));
    },
  }), [products]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useProducts() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useProducts must be used within ProductsProvider");
  return c;
}
