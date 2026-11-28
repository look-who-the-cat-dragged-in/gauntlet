import { Navigate, useSearchParams } from 'react-router';
import { ADMIN_PATH } from '../../config';

/**
 * Players now live on the Teams page (each player belongs to a team). This
 * keeps old links and bookmarks to /players working.
 */
export function Players() {
  const [params] = useSearchParams();
  return <Navigate to={`/${ADMIN_PATH}/teams${params.get('new') ? '?new=1' : ''}`} replace />;
}
