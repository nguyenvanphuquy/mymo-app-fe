import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useI18n } from '../../i18n';
import { fetchAdminAppReviews } from '../../services/adminAppReviewsApi';
import type { AppReviewSummary } from '../../services/appReviewApi';

export default function AdminAppReviewsPanel() {
  const { lang } = useI18n();
  const vi = lang === 'vi';
  const [data, setData] = useState<AppReviewSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState(0);
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { setData(await fetchAdminAppReviews()); }
    catch (e) { setError(e instanceof Error ? e.message : 'Unable to load reviews'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const reviews = data?.reviews.filter(item => !filter || item.rating === filter) ?? [];
  return <View style={s.container}>
    <View style={s.header}><Text style={s.title}>{vi ? 'Đánh giá ứng dụng' : 'App reviews'}</Text><TouchableOpacity onPress={() => void load()} disabled={loading}><Text style={s.link}>{vi ? 'Làm mới' : 'Refresh'}</Text></TouchableOpacity></View>
    {loading && <ActivityIndicator color="#7957D5" />}
    {!!error && <View style={s.card}><Text style={s.error}>{vi ? 'Không thể tải đánh giá: ' : 'Could not load reviews: '}{error}</Text><TouchableOpacity onPress={() => void load()}><Text style={s.link}>{vi ? 'Thử lại' : 'Retry'}</Text></TouchableOpacity></View>}
    {data && <>
      <View style={s.card}><Text style={s.average}>★ {data.averageRating.toFixed(1)} / 5</Text><Text style={s.muted}>{data.totalCount} {vi ? 'lượt đánh giá' : 'reviews'}</Text>
        {[5, 4, 3, 2, 1].map(n => { const count = data.distribution[String(n)] ?? 0; return <View style={s.distribution} key={n}><Text style={s.muted}>{n} ★</Text><View style={s.track}><View style={[s.fill, { width: `${data.totalCount ? count / data.totalCount * 100 : 0}%` }]} /></View><Text style={s.muted}>{count}</Text></View>; })}
      </View>
      <View style={s.filters}>{[0, 5, 4, 3, 2, 1].map(n => <TouchableOpacity key={n} onPress={() => setFilter(n)} style={[s.filter, filter === n && s.filterActive]}><Text style={filter === n ? s.filterActiveText : s.filterText}>{n ? `${n} ★` : (vi ? 'Tất cả' : 'All')}</Text></TouchableOpacity>)}</View>
      {!reviews.length ? <View style={s.card}><Text style={s.muted}>{vi ? 'Không có đánh giá nào.' : 'No reviews found.'}</Text></View> : reviews.map(review => <View style={s.card} key={review.appReviewId}>
        <View style={s.header}><View style={{ flex: 1 }}><Text style={s.name}>{review.displayName || review.userId}</Text><Text style={s.muted}></Text></View><Text style={s.stars}>{'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}</Text></View>
        {!!review.content && <Text style={s.content}>{review.content}</Text>}
        {!!review.imageUrl && <Image source={{ uri: review.imageUrl }} style={s.photo} resizeMode="contain" />}
      </View>)}
    </>}
  </View>;
}
const s = StyleSheet.create({ photo: { width: '100%', height: 200, borderRadius: 12, backgroundColor: '#F1EFF5' }, container: { gap: 12 }, header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }, title: { fontSize: 20, fontWeight: '800', color: '#282237' }, link: { color: '#7957D5', fontWeight: '700', paddingVertical: 8 }, card: { backgroundColor: '#fff', borderRadius: 16, padding: 16, gap: 9 }, average: { color: '#E7A42D', fontSize: 25, fontWeight: '800' }, muted: { color: '#777181', fontSize: 13 }, distribution: { flexDirection: 'row', alignItems: 'center', gap: 10 }, track: { height: 8, backgroundColor: '#F1EFF5', borderRadius: 8, flex: 1, overflow: 'hidden' }, fill: { height: 8, backgroundColor: '#F2B83F', borderRadius: 8 }, filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, filter: { backgroundColor: '#fff', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20 }, filterActive: { backgroundColor: '#7957D5' }, filterText: { color: '#514A60' }, filterActiveText: { color: '#fff', fontWeight: '700' }, name: { fontWeight: '800', color: '#282237' }, stars: { color: '#E7A42D', fontSize: 16 }, content: { color: '#37313E', lineHeight: 21 }, error: { color: '#BD374B' } });
