import useFetch from './useFetch';
import { servicesApi } from '../services/api';

// Loads all (non-archived) services for dropdowns.
export default function useServiceOptions() {
  const { data } = useFetch(() => servicesApi.list({ limit: 100 }), []);
  return data?.data?.services || [];
}
