import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import "./index.css";
import { AdminLayout, AuthProvider, CustomerLayout } from "./ui";
import Terms from "./pages/Terms";
import Privacy from "./pages/Privacy";
import Legal from "./pages/Legal";
import { LangProvider } from "./i18n";
import Splash from "./Splash";
import Home from "./pages/Home";
import Services from "./pages/Services";
import RequestForm from "./pages/RequestForm";
import Orders, { OrderDetail } from "./pages/Orders";
import Payments from "./pages/Payments";
import Account from "./pages/Account";
import AdminLogin from "./pages/admin/AdminLogin";
import Dashboard from "./pages/admin/Dashboard";
import { AdminRequests, AdminRequestDetail } from "./pages/admin/Requests";
import { AdminCustomers, AdminTechnicians, AdminServices } from "./pages/admin/Manage";
import TestnetAdmin from "./pages/admin/Testnet";
import Finance from "./pages/admin/Finance";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <LangProvider>
      <AuthProvider>
        <Splash>
        <Routes>
          <Route element={<CustomerLayout />}>
            <Route path="/" element={<Home />} />
            <Route path="/services" element={<Services />} />
            <Route path="/demande" element={<RequestForm />} />
            <Route path="/commandes" element={<Orders />} />
            <Route path="/commandes/:id" element={<OrderDetail />} />
            <Route path="/paiements" element={<Payments />} />
            <Route path="/compte" element={<Account />} />
            <Route path="/mentions-legales" element={<Legal />} />
            <Route path="/confidentialite" element={<Privacy />} />
            <Route path="/conditions" element={<Terms />} />
          </Route>
          <Route path="/admin/connexion" element={<AdminLogin />} />
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<Dashboard />} />
            <Route path="demandes" element={<AdminRequests />} />
            <Route path="demandes/:id" element={<AdminRequestDetail />} />
            <Route path="clients" element={<AdminCustomers />} />
            <Route path="techniciens" element={<AdminTechnicians />} />
            <Route path="prestations" element={<AdminServices />} />
            <Route path="finance" element={<Finance />} />
            <Route path="testnet" element={<TestnetAdmin />} />
          </Route>
        </Routes>
        </Splash>
      </AuthProvider>
      </LangProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
