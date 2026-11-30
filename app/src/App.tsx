import { Navigate, Route, Routes } from 'react-router';
import BottomNav from './components/BottomNav';
import ActiveWorkoutBar from './components/ActiveWorkoutBar';
import OfflineBanner from './components/OfflineBanner';
import UpdateToast from './components/UpdateToast';
import Home from './screens/Home';
import RegionScreen from './screens/RegionScreen';
import MuscleScreen from './screens/MuscleScreen';
import ExerciseScreen from './screens/ExerciseScreen';
import Summary from './screens/Summary';
import History from './screens/History';
import Settings from './screens/Settings';
import Warmup from './screens/Warmup';

export default function App() {
  return (
    <div className="app">
      <OfflineBanner />
      <ActiveWorkoutBar />
      <main className="content">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/region/:regionId" element={<RegionScreen />} />
          <Route path="/region/:regionId/:muscleId" element={<MuscleScreen />} />
          <Route path="/exercise/:exerciseId" element={<ExerciseScreen />} />
          <Route path="/warmup" element={<Warmup />} />
          <Route path="/summary" element={<Summary />} />
          <Route path="/history" element={<History />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <UpdateToast />
      <BottomNav />
    </div>
  );
}
