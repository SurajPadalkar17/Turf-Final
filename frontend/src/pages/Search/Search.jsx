import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import TurfCard from '../../components/TurfCard/TurfCard';
import FilterPanel from '../../components/FilterPanel/FilterPanel';
import SearchBar from '../../components/SearchBar/SearchBar';
import { getTurfs } from '../../services/turfService';
import { SORT_OPTIONS } from '../../utils/constants';
import styles from './Search.module.css';

function Search() {
  const [searchParams] = useSearchParams();
  const [turfs, setTurfs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState({
    sport: searchParams.get('sport') || '',
    surface: '',
    minPrice: '',
    maxPrice: '',
    rating: '',
    amenities: [],
  });

  useEffect(() => {
    const city = searchParams.get('city') || '';
    const sport = searchParams.get('sport') || '';
    if (sport && sport !== filters.sport) {
      setFilters((prev) => ({ ...prev, sport }));
    }
    loadTurfs(city, sport);
  }, [searchParams]);

  useEffect(() => {
    loadTurfs();
  }, [filters, sort, page]);

  const loadTurfs = async (cityOverride, sportOverride) => {
    setLoading(true);
    try {
      const params = {
        city: cityOverride || searchParams.get('city') || '',
        sport: sportOverride || filters.sport || '',
        surface: filters.surface || '',
        minPrice: filters.minPrice || '',
        maxPrice: filters.maxPrice || '',
        rating: filters.rating || '',
        amenities: filters.amenities?.join(',') || '',
        sort,
        page,
        limit: 12,
      };
      // Remove empty params
      Object.keys(params).forEach((k) => { if (!params[k]) delete params[k]; });
      const { data } = await getTurfs(params);
      setTurfs(data.turfs || []);
      setTotalPages(data.totalPages || 1);
    } catch (err) {
      console.error('Search error:', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={`container ${styles.page}`}>
      <div className={styles.topBar}>
        <SearchBar initialCity={searchParams.get('city') || ''} initialSport={filters.sport} compact />
        <div className={styles.controls}>
          <button className={styles.filterToggle} onClick={() => setShowFilters(!showFilters)}>
            {showFilters ? 'Hide Filters' : 'Filters'} ⚙️
          </button>
          <select value={sort} onChange={(e) => setSort(e.target.value)} className={styles.sortSelect}>
            {SORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </div>
      </div>

      <div className={styles.layout}>
        {showFilters && (
          <div className={styles.sidebar}>
            <FilterPanel filters={filters} onChange={setFilters} />
          </div>
        )}
        <div className={styles.results}>
          {loading ? (
            <div className={styles.grid}>
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="skeleton" style={{ height: 320, borderRadius: 16 }} />
              ))}
            </div>
          ) : turfs.length === 0 ? (
            <div className={styles.empty}>
              <p className={styles.emptyIcon}>🔍</p>
              <h3>No turfs found</h3>
              <p>Try adjusting your filters or search in a different city.</p>
            </div>
          ) : (
            <>
              <div className={styles.grid}>
                {turfs.map((t) => (
                  <TurfCard key={t._id} turf={t} />
                ))}
              </div>
              {totalPages > 1 && (
                <div className={styles.pagination}>
                  {Array.from({ length: totalPages }, (_, i) => (
                    <button
                      key={i + 1}
                      className={`${styles.pageBtn} ${page === i + 1 ? styles.activePage : ''}`}
                      onClick={() => setPage(i + 1)}
                    >
                      {i + 1}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default Search;
