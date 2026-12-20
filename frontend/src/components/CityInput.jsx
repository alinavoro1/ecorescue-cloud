import { useEffect, useId, useState } from 'react';
import api from '../services/api';

/**
 * Text input for a business city that suggests the cities already used,
 * so the same city is not typed in two different ways.
 */
export default function CityInput(props) {
  const listId = useId();
  const [cities, setCities] = useState([]);

  useEffect(() => {
    let ignore = false;
    api
      .get('/api/businesses/cities')
      .then((res) => {
        if (!ignore) setCities(res.data);
      })
      .catch(() => {});
    return () => {
      ignore = true;
    };
  }, []);

  return (
    <>
      <input type="text" list={listId} autoComplete="off" {...props} />
      <datalist id={listId}>
        {cities.map((city) => (
          <option key={city} value={city} />
        ))}
      </datalist>
    </>
  );
}
