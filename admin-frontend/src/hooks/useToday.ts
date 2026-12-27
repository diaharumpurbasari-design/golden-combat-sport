import { useEffect, useState } from 'react';
import { addDays, jakartaDate } from '../utils/calendar';

export function useToday() {
  const [today, setToday] = useState(jakartaDate);
  useEffect(() => {
    const midnight = Date.parse(addDays(today, 1) + 'T00:00:00+07:00');
    const timer = setTimeout(() => setToday(jakartaDate()), Math.max(0, midnight - Date.now()) + 100);
    return () => clearTimeout(timer);
  }, [today]);
  return today;
}
