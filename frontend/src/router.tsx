import { createBrowserRouter, type RouteObject } from 'react-router-dom'
import AppLayout from './components/AppLayout'
import InicioPorRol from './features/auth/InicioPorRol'
import ProtectedRoute from './features/auth/ProtectedRoute'
import { ROLES_POR_RUTA, RUTAS } from './features/auth/rutas'
import AccesoDenegadoPage from './pages/AccesoDenegadoPage'
import RespaldosPage from './pages/admin/RespaldosPage'
import IndicadoresPage from './pages/IndicadoresPage'
import UsuariosPage from './pages/admin/UsuariosPage'
import CatalogoPage from './pages/CatalogoPage'
import CatalogoPublicoPage from './pages/CatalogoPublicoPage'
import DevolucionPage from './pages/DevolucionPage'
import HistorialPrestamosPage from './pages/HistorialPrestamosPage'
import LectoresPage from './pages/LectoresPage'
import LoginPage from './pages/LoginPage'
import NotFoundPage from './pages/NotFoundPage'
import PrestamosPage from './pages/PrestamosPage'
import ReporteMorosidadPage from './pages/ReporteMorosidadPage'

export const rutas: RouteObject[] = [
  { path: RUTAS.login, element: <LoginPage /> },
  { path: RUTAS.consulta, element: <CatalogoPublicoPage /> },
  {
    element: <ProtectedRoute />,
    children: [
      { path: '/', element: <InicioPorRol /> },
      { path: RUTAS.accesoDenegado, element: <AccesoDenegadoPage /> },
      {
        element: <AppLayout />,
        children: [
          {
            element: <ProtectedRoute roles={ROLES_POR_RUTA[RUTAS.usuarios]} />,
            children: [{ path: RUTAS.usuarios, element: <UsuariosPage /> }],
          },
          {
            element: <ProtectedRoute roles={ROLES_POR_RUTA[RUTAS.respaldos]} />,
            children: [{ path: RUTAS.respaldos, element: <RespaldosPage /> }],
          },
          {
            element: <ProtectedRoute roles={ROLES_POR_RUTA[RUTAS.catalogo]} />,
            children: [{ path: RUTAS.catalogo, element: <CatalogoPage /> }],
          },
          {
            element: <ProtectedRoute roles={ROLES_POR_RUTA[RUTAS.lectores]} />,
            children: [{ path: RUTAS.lectores, element: <LectoresPage /> }],
          },
          {
            element: (
              <ProtectedRoute roles={ROLES_POR_RUTA[RUTAS.devolucion]} />
            ),
            children: [{ path: RUTAS.devolucion, element: <DevolucionPage /> }],
          },
          {
            element: <ProtectedRoute roles={ROLES_POR_RUTA[RUTAS.historial]} />,
            children: [
              { path: RUTAS.historial, element: <HistorialPrestamosPage /> },
            ],
          },
          {
            element: <ProtectedRoute roles={ROLES_POR_RUTA[RUTAS.morosidad]} />,
            children: [
              { path: RUTAS.morosidad, element: <ReporteMorosidadPage /> },
            ],
          },
          {
            element: (
              <ProtectedRoute roles={ROLES_POR_RUTA[RUTAS.indicadores]} />
            ),
            children: [
              { path: RUTAS.indicadores, element: <IndicadoresPage /> },
            ],
          },
          {
            element: <ProtectedRoute roles={ROLES_POR_RUTA[RUTAS.prestamos]} />,
            children: [{ path: RUTAS.prestamos, element: <PrestamosPage /> }],
          },
        ],
      },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
]

export const router = createBrowserRouter(rutas)
