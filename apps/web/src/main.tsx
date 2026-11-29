import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import './styles.css';
import { applyTheme, watchSystemTheme } from './lib/theme';
import { RequireUser, SessionProvider } from './lib/session';
import { Account } from './pages/Account';
import { Activity } from './pages/Activity';
import { ExpensePage } from './pages/Expense';
import { GroupPage } from './pages/Group';
import { GroupSettle } from './pages/GroupSettle';
import { ShoppingPage } from './pages/Shopping';
import { Home } from './pages/Home';
import { InvitePage } from './pages/Invite';
import { Login } from './pages/Login';
import { EditExpense, NewExpense, PickGroupForExpense } from './pages/NewExpense';
import { NewGroup } from './pages/NewGroup';
import { PixPage } from './pages/Pix';
import { ReceiptImport } from './pages/ReceiptImport';
import { Settle } from './pages/Settle';
import { Welcome } from './pages/Welcome';
import { ToastProvider } from './ui/kit';

const guarded = (element: React.ReactNode) => <RequireUser>{element}</RequireUser>;

applyTheme();
watchSystemTheme();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <SessionProvider>
        <ToastProvider>
          <Routes>
            <Route path="/bem-vindo" element={<Welcome />} />
            <Route path="/entrar" element={<Login />} />
            <Route path="/convite/:token" element={<InvitePage />} />
            <Route path="/" element={guarded(<Home />)} />
            <Route path="/novo-grupo" element={guarded(<NewGroup />)} />
            <Route path="/nova-despesa" element={guarded(<PickGroupForExpense />)} />
            <Route path="/grupos/:groupId" element={guarded(<GroupPage />)} />
            <Route path="/grupos/:groupId/nova-despesa" element={guarded(<NewExpense />)} />
            <Route path="/grupos/:groupId/recibos/importar" element={guarded(<ReceiptImport />)} />
            <Route path="/grupos/:groupId/despesas/:expenseId" element={guarded(<ExpensePage />)} />
            <Route path="/grupos/:groupId/despesas/:expenseId/editar" element={guarded(<EditExpense />)} />
            <Route path="/grupos/:groupId/acertos" element={guarded(<GroupSettle />)} />
            <Route path="/grupos/:groupId/compras" element={guarded(<ShoppingPage />)} />
            <Route path="/grupos/:groupId/pagar/:toMemberId" element={guarded(<PixPage />)} />
            <Route path="/acertos" element={guarded(<Settle />)} />
            <Route path="/atividade" element={guarded(<Activity />)} />
            <Route path="/conta" element={guarded(<Account />)} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </ToastProvider>
      </SessionProvider>
    </BrowserRouter>
  </StrictMode>,
);
