import { createBrowserRouter, Navigate, Outlet, RouterProvider } from 'react-router';
import { Shell } from './rs/components/Shell';
import { RevenueHome } from './rs/pages/RevenueHome';
import { PlatformHome } from './rs/pages/PlatformHome';

function Layout() {
  return (
    <Shell>
      <Outlet />
    </Shell>
  );
}

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: '/', element: <Navigate to="/platform" replace /> },
      { path: '/platform', element: <PlatformHome /> },
      { path: '/revenue', element: <RevenueHome /> },
    ],
  },
]);

export default function App() {
  return <RouterProvider router={router} />;
}
