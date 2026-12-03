import { Link } from "react-router";
import { PATHS } from "@/routes/paths";

function NotFoundPage() {
  return (
    <div className="flex flex-col items-center justify-center h-full gap-3 p-8 text-center">
      <p className="text-sm font-medium text-blue-600">404</p>
      <h1 className="text-2xl font-bold tracking-tight text-gray-900">Page not found</h1>
      <p className="text-sm text-gray-600">The page you're looking for doesn't exist or has moved.</p>
      <Link
        to={PATHS.dashboard}
        className="mt-2 text-sm font-medium text-blue-600 rounded hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
      >
        Back to dashboard
      </Link>
    </div>
  );
}

export default NotFoundPage;
