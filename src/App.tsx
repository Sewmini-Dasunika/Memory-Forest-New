import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { lazy, Suspense } from "react";
import Home from "./pages/Home";
import About from "./pages/About";
import GrowingTree from "./pages/Index";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();
const TreePreview = import.meta.env.DEV
  ? lazy(() => import("./pages/TreePreview"))
  : null;

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/about" element={<About />} />
          <Route path="/tree" element={<GrowingTree />} />
          {TreePreview && (
            <Route
              path="/tree-preview"
              element={<Suspense fallback={<div className="p-8 text-amber-50">Loading tree preview…</div>}><TreePreview /></Suspense>}
            />
          )}
          {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
