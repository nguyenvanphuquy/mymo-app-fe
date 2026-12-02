import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Image, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { uploadMedia } from '../services/mediaApi';
import { buildImageFormData, guessImageMeta } from '../utils/imageFormData';
import { useI18n } from '../i18n';
import { deleteAppReview, getAppReviewSummary, saveAppReview, type AppReviewSummary } from '../services/appReviewApi';

const tags = ['ui', 'map', 'speed', 'friends', 'ai_hana', 'chat', 'places', 'needs_improvement'] as const;
const labels = { vi: ['Giao diện', 'Bản đồ', 'Tốc độ', 'Bạn bè', 'AI Hana', 'Trò chuyện', 'Địa điểm', 'Cần cải thiện'], en: ['Interface', 'Map', 'Speed', 'Friends', 'AI Hana', 'Chat', 'Places', 'Needs improvement'] };
export default function AppReviewSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { lang } = useI18n();
  const vi = lang === 'vi';
  const [summary, setSummary] = useState<AppReviewSummary | null>(null);
  const [rating, setRating] = useState(0);
  const [selected, setSelected] = useState<string[]>([]);
  const [content, setContent] = useState('');
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [newImage, setNewImage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const data = await getAppReviewSummary(); setSummary(data);
      setRating(data.myReview?.rating ?? 0); setSelected(data.myReview?.tags ?? []); setContent(data.myReview?.content ?? ''); setImageUrl(data.myReview?.imageUrl ?? null); setNewImage(null);
    } catch (e) { setError(e instanceof Error ? e.message : (vi ? 'Không tải được đánh giá' : 'Could not load reviews')); }
    finally { setLoading(false); }
  }, [vi]);
  useEffect(() => { if (visible) void load(); }, [visible, load]);
  const pickImage = async () => {
    try {
      if (Platform.OS !== 'web') {
        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) { setError(vi ? 'Vui lòng cho phép truy cập thư viện ảnh.' : 'Please allow access to your photo library.'); return; }
      }
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
      if (!result.canceled && result.assets[0]) { setNewImage(result.assets[0].uri); setError(''); }
    } catch (e) { setError(e instanceof Error ? e.message : (vi ? 'Không thể chọn ảnh' : 'Could not select image')); }
  };
  const save = async () => {
    if (!rating) { setError(vi ? 'Vui lòng chọn số sao.' : 'Please select a rating.'); return; }
    setSaving(true); setError('');
    try {
      let uploadedUrl = imageUrl;
      if (newImage) {
        const meta = guessImageMeta(newImage);
        const uploaded = await uploadMedia(await buildImageFormData(newImage, meta.fileName, meta.fileType));
        if (!uploaded.url) throw new Error(vi ? 'Không nhận được đường dẫn ảnh.' : 'Image upload returned no URL.');
        uploadedUrl = uploaded.url; setImageUrl(uploadedUrl); setNewImage(null);
      }
      const saved = await saveAppReview(rating, selected, content.trim(), uploadedUrl);
      if (uploadedUrl && saved.imageUrl !== uploadedUrl) {
        throw new Error(vi ? 'Máy chủ chưa lưu được ảnh. Vui lòng cập nhật và khởi động lại backend, sau đó lưu lại đánh giá.' : 'The server did not save the image. Update and restart the backend, then save the review again.');
      }
      await load();
    }
    catch (e) { setError(e instanceof Error ? e.message : (vi ? 'Không thể lưu đánh giá' : 'Could not save review')); }
    finally { setSaving(false); }
  };
  const remove = async () => {
    setSaving(true); setError('');
    try { await deleteAppReview(); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : (vi ? 'Không thể xóa đánh giá' : 'Could not delete review')); }
    finally { setSaving(false); }
  };
  return <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
    <View style={s.page}><View style={s.header}><Text style={s.title}>{vi ? 'Đánh giá MYMO' : 'Rate MYMO'}</Text><TouchableOpacity accessibilityLabel={vi ? 'Đóng' : 'Close'} onPress={onClose}><Ionicons name="close" size={26} color="#252333" /></TouchableOpacity></View>
    {loading && !summary ? <ActivityIndicator style={s.loader} /> : <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.body}>
      {summary && <View style={s.card}><Text style={s.heading}>★ {summary.averageRating.toFixed(1)} / 5</Text><Text style={s.muted}>{summary.totalCount} {vi ? 'đánh giá' : 'reviews'}</Text></View>}
      <View style={s.card}><Text style={s.heading}>{summary?.myReview ? (vi ? 'Đánh giá của bạn' : 'Your review') : (vi ? 'Bạn thấy MYMO thế nào?' : 'How is MYMO?')}</Text>
      <View style={s.stars}>{[1,2,3,4,5].map(n => <TouchableOpacity key={n} accessibilityRole="button" accessibilityLabel={`${n} ${vi ? 'sao' : 'stars'}`} onPress={() => setRating(n)}><Ionicons name={n <= rating ? 'star' : 'star-outline'} size={34} color="#F5AD32" /></TouchableOpacity>)}</View>
      <View style={s.tags}>{tags.map((tag, i) => <TouchableOpacity key={tag} onPress={() => setSelected(prev => prev.includes(tag) ? prev.filter(x => x !== tag) : [...prev, tag])} style={[s.tag, selected.includes(tag) && s.tagSelected]}><Text style={s.tagText}>{labels[vi ? 'vi' : 'en'][i]}</Text></TouchableOpacity>)}</View>
      <TextInput style={s.input} multiline maxLength={1000} value={content} onChangeText={setContent} placeholder={vi ? 'Chia sẻ trải nghiệm của bạn (không bắt buộc)' : 'Share your experience (optional)'} textAlignVertical="top" /><Text style={s.muted}>{content.length}/1000</Text>
      {(newImage || imageUrl) && <View><Image source={{ uri: newImage || imageUrl || '' }} style={s.photo} /><TouchableOpacity disabled={saving} onPress={() => { setNewImage(null); setImageUrl(null); }}><Text style={s.delete}>{vi ? 'Xóa ảnh' : 'Remove photo'}</Text></TouchableOpacity></View>}
      <TouchableOpacity disabled={saving} onPress={() => void pickImage()}><Text style={s.retry}>{newImage || imageUrl ? (vi ? 'Đổi ảnh' : 'Change photo') : (vi ? '+ Thêm ảnh' : '+ Add photo')}</Text></TouchableOpacity>
      <TouchableOpacity style={s.button} disabled={saving} onPress={save}><Text style={s.buttonText}>{saving ? '...' : (vi ? 'Lưu đánh giá' : 'Save review')}</Text></TouchableOpacity>
      {summary?.myReview && <TouchableOpacity disabled={saving} onPress={() => { if (typeof window !== 'undefined' && typeof window.confirm === 'function') { if (window.confirm(vi ? 'Xóa đánh giá của bạn?' : 'Delete your review?')) void remove(); } else Alert.alert(vi ? 'Xóa đánh giá?' : 'Delete review?', '', [{ text: vi ? 'Hủy' : 'Cancel', style: 'cancel' }, { text: vi ? 'Xóa' : 'Delete', style: 'destructive', onPress: () => void remove() }]); }}><Text style={s.delete}>{vi ? 'Xóa đánh giá' : 'Delete review'}</Text></TouchableOpacity>}</View>
      {!!error && <View><Text style={s.error}>{error}</Text><TouchableOpacity onPress={() => void load()}><Text style={s.retry}>{vi ? 'Thử tải lại' : 'Retry loading'}</Text></TouchableOpacity></View>}
      {summary && <View style={s.card}><Text style={s.heading}>{vi ? 'Đánh giá gần đây' : 'Recent reviews'}</Text>{summary.reviews.length === 0 ? <Text style={s.muted}>{vi ? 'Chưa có đánh giá nào.' : 'No reviews yet.'}</Text> : summary.reviews.map(review => <View style={s.review} key={review.appReviewId}><Text style={s.name}>{review.displayName}</Text><Text style={s.gold}>{'★'.repeat(review.rating)}{'☆'.repeat(5-review.rating)}</Text>{!!review.content && <Text>{review.content}</Text>}{!!review.imageUrl && <Image source={{ uri: review.imageUrl }} style={s.photo} />}</View>)}</View>}
    </ScrollView>}</View>
  </Modal>;
}
const s = StyleSheet.create({ photo: { width: '100%', height: 200, borderRadius: 12, backgroundColor: '#F1EFF6' }, page: { flex: 1, backgroundColor: '#F7F6FA', paddingTop: 45 }, header: { paddingHorizontal: 20, paddingBottom: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, title: { fontSize: 22, fontWeight: '800', color: '#252333' }, loader: { marginTop: 50 }, body: { padding: 16, gap: 14, paddingBottom: 40 }, card: { backgroundColor: '#fff', padding: 18, borderRadius: 18, gap: 10 }, heading: { fontSize: 17, fontWeight: '800', color: '#252333' }, muted: { color: '#777', fontSize: 13 }, stars: { flexDirection: 'row', gap: 9, marginVertical: 6 }, tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, tag: { borderRadius: 20, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: '#F1EFF6' }, tagSelected: { backgroundColor: '#DED5FB' }, tagText: { color: '#51466D', fontWeight: '600' }, input: { backgroundColor: '#F7F6FA', borderRadius: 12, padding: 12, minHeight: 100, color: '#252333' }, button: { backgroundColor: '#8063DE', borderRadius: 12, padding: 14, alignItems: 'center' }, buttonText: { color: 'white', fontWeight: '800' }, delete: { color: '#C54555', textAlign: 'center', padding: 8 }, error: { color: '#C54555' }, retry: { color: '#7355C8', paddingVertical: 8 }, review: { borderTopWidth: 1, borderColor: '#EEE', paddingTop: 12, gap: 4 }, name: { fontWeight: '700' }, gold: { color: '#EAA62B' } });
