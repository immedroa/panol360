import React, { useState } from 'react';
import { Lock, LogIn, ShieldCheck } from 'lucide-react';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { FieldLabel, Input } from '../ui/input';
import { useAppData } from '../../context/AppDataContext';
import { appRepository } from '../../services/repositoryFactory';

const DEMO_ACCOUNTS = [
  { label: 'Administrador', email: 'admin@elpanol.demo', pass: 'Admin360!', desc: 'Acceso total' },
  { label: 'Comercial', email: 'comercial@elpanol.demo', pass: 'Comercial360!', desc: 'CRM y cotizaciones' },
  { label: 'Logística', email: 'logistica@elpanol.demo', pass: 'Logistica360!', desc: 'Inventario y despachos' },
  { label: 'Cliente B2B (Andina Sur)', email: 'compras@andinadelsur.demo', pass: 'Cliente360!', desc: 'Portal B2B' },
  { label: 'Cliente B2B (Cordillera Alta)', email: 'compras@cordilleraalta.demo', pass: 'Cliente360!', desc: 'Portal B2B' },
];

export function LoginScreen() {
  const { login } = useAppData();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const showDemoQuickAccess = import.meta.env.VITE_APP_ENV !== 'production';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError('Ingresa tu correo corporativo y contraseña.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await login(email.trim(), password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo iniciar sesión.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-center px-4 py-10">
      <div className="mx-auto w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg bg-[#14283F] text-sm font-bold text-white">
            EP
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#14283F]">EL PAÑOL 360</h1>
          <p className="text-xs text-[#64748B]">
            El Pañol Herramientas · Plataforma Integrada de Gestión Comercial, Logística y Portal B2B
          </p>
        </div>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Iniciar sesión</CardTitle>
              <CardDescription>
                Acceso autenticado para Backoffice empresarial y Portal B2B de clientes
              </CardDescription>
            </div>
            <Lock className="h-4 w-4 text-[#64748B]" />
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div
                  role="alert"
                  className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#DC2626]"
                >
                  {error}
                </div>
              )}

              <div>
                <FieldLabel htmlFor="login-email" required>
                  Correo corporativo
                </FieldLabel>
                <Input
                  id="login-email"
                  type="email"
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="usuario@elpanol.demo"
                />
              </div>

              <div>
                <FieldLabel htmlFor="login-password" required>
                  Contraseña
                </FieldLabel>
                <Input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                />
              </div>

              <Button type="submit" variant="primary" className="w-full" disabled={submitting}>
                <LogIn className="h-4 w-4" />
                {submitting ? 'Verificando credenciales...' : 'Ingresar a la plataforma'}
              </Button>
            </form>
          </CardContent>
        </Card>

        {showDemoQuickAccess && (
          <Card>
            <CardHeader className="py-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#14283F]" />
                <CardTitle className="text-xs">Cuentas de demostración académica (entorno no productivo)</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="space-y-2 p-4">
              <p className="text-[11px] text-[#64748B]">
                Haz clic en un rol para completar sus credenciales de prueba en el formulario:
              </p>
              <div className="grid grid-cols-1 gap-1.5">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => {
                      setEmail(acc.email);
                      setPassword(acc.pass);
                      setError(null);
                    }}
                    className="flex items-center justify-between rounded-md border border-slate-200 bg-slate-50/70 px-3 py-2 text-left text-xs transition-colors hover:border-[#C2410C]/50 hover:bg-white"
                  >
                    <div>
                      <span className="font-semibold text-[#0F172A]">{acc.label}</span>
                      <span className="ml-2 font-mono text-[11px] text-[#64748B]">{acc.email}</span>
                    </div>
                    <span className="text-[11px] text-[#C2410C] font-medium">{acc.desc}</span>
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        <p className="text-center text-[11px] text-[#64748B]">
          Proveedor de datos: {appRepository.providerName} · Moneda PEN · America/Lima
        </p>
      </div>
    </div>
  );
}
