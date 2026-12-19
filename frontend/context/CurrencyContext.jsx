"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
} from "react";

export const AVAILABLE_CURRENCIES = [
  { code: "USD", label: "USD ($)", name: "US Dollar" },
  { code: "EUR", label: "EUR (€)", name: "Euro" },
  { code: "GBP", label: "GBP (£)", name: "British Pound" },
  { code: "INR", label: "INR (₹)", name: "Indian Rupee" },
  { code: "AUD", label: "AUD (A$)", name: "Australian Dollar" },
  { code: "CAD", label: "CAD (C$)", name: "Canadian Dollar" },
  { code: "AED", label: "AED", name: "UAE Dirham" },
  { code: "CHF", label: "CHF", name: "Swiss Franc" },
  { code: "CNY", label: "CNY (¥)", name: "Chinese Yuan" },
  { code: "HKD", label: "HKD (HK$)", name: "Hong Kong Dollar" },
  { code: "JPY", label: "JPY (¥)", name: "Japanese Yen" },
  { code: "NZD", label: "NZD (NZ$)", name: "New Zealand Dollar" },
  { code: "PHP", label: "PHP (₱)", name: "Philippine Peso" },
  { code: "SGD", label: "SGD (S$)", name: "Singapore Dollar" },
];

const RATES_CACHE_KEY = "app_fx_rates_v1";
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

const CurrencyContext = createContext({
  currency: "USD",
  setCurrency: () => {},
  rates: { USD: 1 },
  ratesLoading: false,
  ratesUpdatedAt: null,
  convertAmount: (amount) => Number(amount) || 0,
  formatCurrency: (amount) => `$${Number(amount || 0).toFixed(2)}`,
});

export function CurrencyProvider({ children }) {
  const [currency, setCurrencyState] = useState("USD");
  const [rates, setRates] = useState({ USD: 1 });
  const [ratesLoading, setRatesLoading] = useState(false);
  const [ratesUpdatedAt, setRatesUpdatedAt] = useState(null);

  // Restore preferred currency
  useEffect(() => {
    try {
      const saved = localStorage.getItem("app_default_currency");
      if (saved && AVAILABLE_CURRENCIES.some((c) => c.code === saved)) {
        setCurrencyState(saved);
      }
    } catch {}
  }, []);

  // Fetch live exchange rates (base USD) with 1-hour cache
  useEffect(() => {
    let cancelled = false;

    async function loadRates() {
      // Load cached rates first for instant conversion
      try {
        const cachedRaw = localStorage.getItem(RATES_CACHE_KEY);
        if (cachedRaw) {
          const cached = JSON.parse(cachedRaw);
          if (cached?.rates && typeof cached.rates === "object") {
            if (!cancelled) {
              setRates(cached.rates);
              setRatesUpdatedAt(cached.timestamp || null);
            }
            if (Date.now() - (cached.timestamp || 0) < CACHE_TTL_MS) {
              return;
            }
          }
        }
      } catch {}

      if (!cancelled) setRatesLoading(true);
      try {
        const res = await fetch("https://open.er-api.com/v6/latest/USD");
        if (!res.ok) throw new Error(`FX API error (${res.status})`);
        const json = await res.json();
        if (json?.result === "success" && json?.rates && !cancelled) {
          const timestamp = Date.now();
          setRates(json.rates);
          setRatesUpdatedAt(timestamp);
          try {
            localStorage.setItem(
              RATES_CACHE_KEY,
              JSON.stringify({ rates: json.rates, timestamp })
            );
          } catch {}
        }
      } catch (err) {
        console.warn("Could not fetch live exchange rates:", err);
      } finally {
        if (!cancelled) setRatesLoading(false);
      }
    }

    loadRates();
    return () => {
      cancelled = true;
    };
  }, []);

  const setCurrency = useCallback((nextCode) => {
    const code = String(nextCode || "USD").toUpperCase();
    setCurrencyState(code);
    try {
      localStorage.setItem("app_default_currency", code);
    } catch {}
    window.dispatchEvent(new CustomEvent("currency-changed", { detail: code }));
  }, []);

  const convertAmount = useCallback(
    (amount = 0, fromCode = "USD", toCode) => {
      const value = Number(amount) || 0;
      const from = String(fromCode || "USD").toUpperCase();
      const to = String(toCode || currency || "USD").toUpperCase();

      if (from === to) return value;

      const fromRate = Number(rates?.[from]);
      const toRate = Number(rates?.[to]);

      if (!fromRate || !toRate || fromRate <= 0) {
        return value;
      }

      // Convert via USD base
      const inUsd = value / fromRate;
      return inUsd * toRate;
    },
    [currency, rates]
  );

  const formatCurrency = useCallback(
    (amount = 0, fromCode = "USD", overrideToCode) => {
      const targetCode = String(overrideToCode || currency || "USD").toUpperCase();
      const converted = convertAmount(amount, fromCode, targetCode);

      try {
        return new Intl.NumberFormat("en-US", {
          style: "currency",
          currency: targetCode,
          minimumFractionDigits: targetCode === "JPY" ? 0 : 2,
          maximumFractionDigits: targetCode === "JPY" ? 0 : 2,
        }).format(converted);
      } catch {
        return `${targetCode} ${converted.toFixed(2)}`;
      }
    },
    [currency, convertAmount]
  );

  return (
    <CurrencyContext.Provider
      value={{
        currency,
        setCurrency,
        rates,
        ratesLoading,
        ratesUpdatedAt,
        convertAmount,
        formatCurrency,
      }}
    >
      {children}
    </CurrencyContext.Provider>
  );
}

export function useCurrency() {
  return useContext(CurrencyContext);
}