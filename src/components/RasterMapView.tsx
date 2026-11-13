import React, {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  View,
  Image,
  StyleSheet,
  PanResponder,
  Dimensions,
  type StyleProp,
  type ViewStyle,
  type GestureResponderEvent,
  type PanResponderGestureState,
} from 'react-native';
import { MAPBOX_ACCESS_TOKEN } from '../constants/mapbox';

const TILE = 256;
const MIN_ZOOM = 2;
const MAX_ZOOM = 18;

export type LngLat = [number, number];

export type MapCameraHandle = {
  flyTo: (center: LngLat, duration?: number) => void;
  zoomTo: (zoom: number, duration?: number) => void;
  setCamera: (opts: {
    centerCoordinate?: LngLat;
    zoomLevel?: number;
    animationDuration?: number;
  }) => void;
};

type MapState = {
  center: LngLat;
  zoom: number;
  width: number;
  height: number;
  panX: number;
  panY: number;
};

const MapStateContext = createContext<MapState | null>(null);
const CameraApiContext = createContext<MapCameraHandle | null>(null);

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

function lngLatToWorld(lng: number, lat: number, zoom: number) {
  const scale = TILE * Math.pow(2, zoom);
  const x = ((lng + 180) / 360) * scale;
  const clampedLat = clamp(lat, -85.051128, 85.051128);
  const sin = Math.sin((clampedLat * Math.PI) / 180);
  const y = (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale;
  return { x, y };
}

function worldToLngLat(x: number, y: number, zoom: number): LngLat {
  const scale = TILE * Math.pow(2, zoom);
  const lng = (x / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / scale;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return [lng, lat];
}

function wrapTile(n: number, z: number) {
  const max = Math.pow(2, z);
  return ((n % max) + max) % max;
}

function tileUrl(z: number, x: number, y: number) {
  return `https://api.mapbox.com/styles/v1/mapbox/streets-v12/tiles/${TILE}/${z}/${x}/${y}@2x?access_token=${MAPBOX_ACCESS_TOKEN}`;
}

type MapViewProps = {
  style?: StyleProp<ViewStyle>;
  styleURL?: string;
  surfaceView?: boolean;
  zoomEnabled?: boolean;
  scrollEnabled?: boolean;
  pitchEnabled?: boolean;
  rotateEnabled?: boolean;
  logoEnabled?: boolean;
  attributionEnabled?: boolean;
  compassEnabled?: boolean;
  scaleBarEnabled?: boolean;
  onDidFinishLoadingMap?: () => void;
  onDidFinishLoadingStyle?: () => void;
  onMapLoadingError?: () => void;
  onCameraChanged?: (state: { properties: { zoom: number; center: LngLat } }) => void;
  onMapIdle?: (state: { properties: { center: LngLat; zoom: number } }) => void;
  children?: React.ReactNode;
};

function touchDistance(event: GestureResponderEvent) {
  const touches = event.nativeEvent.touches;
  if (!touches || touches.length < 2) return 0;
  return Math.hypot(
    touches[0].pageX - touches[1].pageX,
    touches[0].pageY - touches[1].pageY,
  );
}

function touchCentroid(event: GestureResponderEvent) {
  const touches = event.nativeEvent.touches;
  if (!touches || touches.length < 2) {
    return { x: event.nativeEvent.pageX, y: event.nativeEvent.pageY };
  }
  return {
    x: (touches[0].pageX + touches[1].pageX) / 2,
    y: (touches[0].pageY + touches[1].pageY) / 2,
  };
}

export const MapView = forwardRef<MapCameraHandle, MapViewProps>(function MapView(
  {
    style,
    scrollEnabled = true,
    zoomEnabled = true,
    onDidFinishLoadingMap,
    onDidFinishLoadingStyle,
    onMapLoadingError,
    onCameraChanged,
    onMapIdle,
    children,
  },
  ref,
) {
  const [size, setSize] = useState(() => {
    const win = Dimensions.get('window');
    return { width: win.width, height: Math.max(win.height - 160, 400) };
  });
  const [center, setCenter] = useState<LngLat>([106.8376, 10.8382]);
  const [zoom, setZoom] = useState(14.5);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [pinchScale, setPinchScale] = useState(1);
  const [ready, setReady] = useState(false);
  const initialRef = useRef(false);
  const gesture = useRef({
    mode: 'none' as 'none' | 'pan' | 'pinch',
    startCenter: [106.8376, 10.8382] as LngLat,
    startZoom: 14.5,
    startDist: 1,
    startCx: 0,
    startCy: 0,
    viewX: 0,
    viewY: 0,
  });
  const layoutRef = useRef({ x: 0, y: 0, width: 0, height: 0 });
  const centerRef = useRef(center);
  const zoomRef = useRef(zoom);
  centerRef.current = center;
  zoomRef.current = zoom;

  const emitCamera = useCallback(
    (nextCenter: LngLat, nextZoom: number, idle = false) => {
      const payload = { properties: { zoom: nextZoom, center: nextCenter } };
      onCameraChanged?.(payload);
      if (idle) onMapIdle?.(payload);
    },
    [onCameraChanged, onMapIdle],
  );

  const applyCenterZoom = useCallback(
    (nextCenter: LngLat, nextZoom: number, idle = true) => {
      const z = clamp(nextZoom, MIN_ZOOM, MAX_ZOOM);
      const lng = ((nextCenter[0] + 540) % 360) - 180;
      const lat = clamp(nextCenter[1], -85, 85);
      const c: LngLat = [lng, lat];
      setCenter(c);
      setZoom(z);
      setPan({ x: 0, y: 0 });
      emitCamera(c, z, idle);
    },
    [emitCamera],
  );

  const api = useMemo<MapCameraHandle>(
    () => ({
      flyTo: (c) => applyCenterZoom(c, zoomRef.current),
      zoomTo: (z) => applyCenterZoom(centerRef.current, z),
      setCamera: (opts) =>
        applyCenterZoom(
          opts.centerCoordinate ?? centerRef.current,
          opts.zoomLevel ?? zoomRef.current,
        ),
    }),
    [applyCenterZoom],
  );

  useImperativeHandle(ref, () => api, [api]);

  const initFromCamera = useCallback((settings?: { centerCoordinate?: LngLat; zoomLevel?: number }) => {
    if (initialRef.current || !settings) return;
    initialRef.current = true;
    if (settings.centerCoordinate) setCenter(settings.centerCoordinate);
    if (typeof settings.zoomLevel === 'number') setZoom(settings.zoomLevel);
  }, []);

  const cameraApi = useMemo<MapCameraHandle & { init?: typeof initFromCamera }>(
    () => ({ ...api, init: initFromCamera }),
    [api, initFromCamera],
  );

  const commitGesture = useCallback((event?: GestureResponderEvent, g?: PanResponderGestureState) => {
    const gest = gesture.current;
    if (gest.mode === 'pinch') {
      const dist = event ? touchDistance(event) : 0;
      const liveScale = dist > 0 && gest.startDist > 0 ? dist / gest.startDist : pinchScale;
      const nextZoom = clamp(gest.startZoom + Math.log2(Math.max(liveScale, 0.05)), MIN_ZOOM, MAX_ZOOM);
      applyCenterZoom(gest.startCenter, nextZoom, true);
    } else if (gest.mode === 'pan' && g) {
      const world = lngLatToWorld(gest.startCenter[0], gest.startCenter[1], gest.startZoom);
      const next = worldToLngLat(world.x - g.dx, world.y - g.dy, gest.startZoom);
      applyCenterZoom(next, gest.startZoom, true);
    }
    gesture.current.mode = 'none';
    setPan({ x: 0, y: 0 });
    setPinchScale(1);
  }, [applyCenterZoom, pinchScale]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: (event) =>
          zoomEnabled && (event.nativeEvent.touches?.length ?? 0) >= 2,
        onStartShouldSetPanResponderCapture: (event) =>
          zoomEnabled && (event.nativeEvent.touches?.length ?? 0) >= 2,
        onMoveShouldSetPanResponder: (event, g) => {
          if (zoomEnabled && (event.nativeEvent.touches?.length ?? 0) >= 2) return true;
          return scrollEnabled && (Math.abs(g.dx) > 8 || Math.abs(g.dy) > 8);
        },
        onMoveShouldSetPanResponderCapture: (event) =>
          zoomEnabled && (event.nativeEvent.touches?.length ?? 0) >= 2,
        onPanResponderGrant: (event) => {
          const touches = event.nativeEvent.touches?.length ?? 1;
          gesture.current = {
            mode: touches >= 2 && zoomEnabled ? 'pinch' : 'pan',
            startCenter: centerRef.current,
            startZoom: zoomRef.current,
            startDist: Math.max(touchDistance(event), 1),
            startCx: touchCentroid(event).x,
            startCy: touchCentroid(event).y,
            viewX: 0,
            viewY: 0,
          };
          setPan({ x: 0, y: 0 });
          setPinchScale(1);
        },
        onPanResponderMove: (event: GestureResponderEvent, g: PanResponderGestureState) => {
          const touches = event.nativeEvent.touches?.length ?? 1;
          if (touches >= 2 && zoomEnabled) {
            if (gesture.current.mode !== 'pinch') {
              gesture.current.mode = 'pinch';
              gesture.current.startDist = Math.max(touchDistance(event), 1);
              gesture.current.startCx = touchCentroid(event).x;
              gesture.current.startCy = touchCentroid(event).y;
              gesture.current.startCenter = centerRef.current;
              gesture.current.startZoom = zoomRef.current;
            }
            const dist = touchDistance(event);
            const scale = dist / Math.max(gesture.current.startDist, 1);
            const c = touchCentroid(event);
            const liveScale = clamp(scale, 0.4, 4);
            setPinchScale(liveScale);
            setPan({
              x: c.x - gesture.current.startCx,
              y: c.y - gesture.current.startCy,
            });
            emitCamera(
              gesture.current.startCenter,
              clamp(gesture.current.startZoom + Math.log2(Math.max(liveScale, 0.05)), MIN_ZOOM, MAX_ZOOM),
              false,
            );
            return;
          }
          gesture.current.mode = 'pan';
          setPinchScale(1);
          setPan({ x: g.dx, y: g.dy });
        },
        onPanResponderRelease: (event, g) => commitGesture(event, g),
        onPanResponderTerminate: (event, g) => commitGesture(event, g),
      }),
    [commitGesture, emitCamera, scrollEnabled, zoomEnabled],
  );

  const tiles = useMemo(() => {
    if (size.width <= 0 || size.height <= 0) return [];
    const zInt = clamp(Math.round(zoom), MIN_ZOOM, MAX_ZOOM);
    const world = lngLatToWorld(center[0], center[1], zInt);
    const max = Math.pow(2, zInt);
    const pad = TILE;
    const minX = Math.floor((world.x - size.width / 2 - pad) / TILE);
    const maxX = Math.floor((world.x + size.width / 2 + pad) / TILE);
    const minY = Math.max(0, Math.floor((world.y - size.height / 2 - pad) / TILE));
    const maxY = Math.min(max - 1, Math.floor((world.y + size.height / 2 + pad) / TILE));
    const list: { key: string; left: number; top: number; uri: string }[] = [];
    for (let ty = minY; ty <= maxY; ty++) {
      for (let tx = minX; tx <= maxX; tx++) {
        const wrappedX = wrapTile(tx, zInt);
        list.push({
          key: `${zInt}/${wrappedX}/${ty}`,
          left: tx * TILE - world.x + size.width / 2,
          top: ty * TILE - world.y + size.height / 2,
          uri: tileUrl(zInt, wrappedX, ty),
        });
      }
    }
    return list;
  }, [center, zoom, size]);

  useEffect(() => {
    if (ready || tiles.length === 0) return;
    const t = setTimeout(() => {
      setReady(true);
      onDidFinishLoadingMap?.();
      onDidFinishLoadingStyle?.();
    }, 350);
    return () => clearTimeout(t);
  }, [tiles, ready, onDidFinishLoadingMap, onDidFinishLoadingStyle]);

  const mapState = useMemo<MapState>(
    () => ({
      center,
      zoom: clamp(Math.round(zoom), MIN_ZOOM, MAX_ZOOM),
      width: size.width,
      height: size.height,
      panX: pan.x,
      panY: pan.y,
    }),
    [center, zoom, size, pan],
  );

  return (
    <CameraApiContext.Provider value={cameraApi}>
      <MapStateContext.Provider value={mapState}>
        <View
          style={[styles.root, style]}
          onLayout={e => {
            const { width, height, x, y } = e.nativeEvent.layout;
            layoutRef.current = { x, y, width, height };
            if (width !== size.width || height !== size.height) setSize({ width, height });
          }}
          onTouchStart={event => {
            if (!zoomEnabled || (event.nativeEvent.touches?.length ?? 0) < 2) return;
            const c = touchCentroid(event);
            gesture.current = {
              mode: 'pinch',
              startCenter: centerRef.current,
              startZoom: zoomRef.current,
              startDist: Math.max(touchDistance(event), 1),
              startCx: c.x,
              startCy: c.y,
              viewX: 0,
              viewY: 0,
            };
            setPan({ x: 0, y: 0 });
            setPinchScale(1);
          }}
          onTouchMove={event => {
            if (!zoomEnabled || (event.nativeEvent.touches?.length ?? 0) < 2) return;
            if (gesture.current.mode !== 'pinch') {
              const c = touchCentroid(event);
              gesture.current.mode = 'pinch';
              gesture.current.startDist = Math.max(touchDistance(event), 1);
              gesture.current.startCx = c.x;
              gesture.current.startCy = c.y;
              gesture.current.startCenter = centerRef.current;
              gesture.current.startZoom = zoomRef.current;
            }
            const dist = touchDistance(event);
            const liveScale = clamp(dist / Math.max(gesture.current.startDist, 1), 0.4, 4);
            const c = touchCentroid(event);
            setPinchScale(liveScale);
            setPan({
              x: c.x - gesture.current.startCx,
              y: c.y - gesture.current.startCy,
            });
          }}
          onTouchEnd={event => {
            if (gesture.current.mode === 'pinch' && (event.nativeEvent.touches?.length ?? 0) < 2) {
              commitGesture(event);
            }
          }}
          onTouchCancel={event => {
            if (gesture.current.mode === 'pinch') commitGesture(event);
          }}
          {...panResponder.panHandlers}
        >
          <View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              {
                transform: [
                  { translateX: pan.x },
                  { translateY: pan.y },
                  { scale: pinchScale },
                ],
              },
            ]}
          >
            {tiles.map(tile => (
              <Image
                key={tile.key}
                source={{ uri: tile.uri }}
                onError={() => onMapLoadingError?.()}
                style={{
                  position: 'absolute',
                  left: tile.left,
                  top: tile.top,
                  width: TILE,
                  height: TILE,
                  backgroundColor: '#E7EEF2',
                }}
              />
            ))}
          </View>
          <View
            pointerEvents="box-none"
            style={[
              StyleSheet.absoluteFill,
              {
                transform: [
                  { translateX: pan.x },
                  { translateY: pan.y },
                  { scale: pinchScale },
                ],
              },
            ]}
          >
            {children}
          </View>
        </View>
      </MapStateContext.Provider>
    </CameraApiContext.Provider>
  );
});

export const Camera = forwardRef<MapCameraHandle, {
  defaultSettings?: { centerCoordinate?: LngLat; zoomLevel?: number };
}>(function Camera({ defaultSettings }, ref) {
  const api = useContext(CameraApiContext) as (MapCameraHandle & { init?: (s: any) => void }) | null;
  useImperativeHandle(ref, () => api ?? {
    flyTo: () => {},
    zoomTo: () => {},
    setCamera: () => {},
  }, [api]);
  useEffect(() => {
    api?.init?.(defaultSettings);
  }, [api, defaultSettings]);
  return null;
});

export function MarkerView({
  coordinate,
  anchor = { x: 0.5, y: 1 },
  children,
}: {
  coordinate: LngLat;
  anchor?: { x: number; y: number };
  children?: React.ReactNode;
}) {
  const map = useContext(MapStateContext);
  const [box, setBox] = useState({ w: 0, h: 0 });
  if (!map || map.width <= 0) return null;
  const world = lngLatToWorld(coordinate[0], coordinate[1], map.zoom);
  const center = lngLatToWorld(map.center[0], map.center[1], map.zoom);
  const x = map.width / 2 + (world.x - center.x);
  const y = map.height / 2 + (world.y - center.y);
  if (x < -160 || y < -160 || x > map.width + 160 || y > map.height + 160) return null;
  return (
    <View
      pointerEvents="box-none"
      onLayout={e => {
        const { width, height } = e.nativeEvent.layout;
        if (width !== box.w || height !== box.h) setBox({ w: width, h: height });
      }}
      style={{
        position: 'absolute',
        left: x - box.w * anchor.x,
        top: y - box.h * anchor.y,
        zIndex: 2,
        opacity: box.w > 0 ? 1 : 0,
      }}
    >
      {children}
    </View>
  );
}

export function UserLocation(_props: any) {
  return null;
}

export function ShapeSource({ children }: { id?: string; shape?: any; children?: React.ReactNode }) {
  return <>{children}</>;
}

export function HeatmapLayer(_props: any) {
  return null;
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: '#D9E8F2',
  },
});

export default MapView;
