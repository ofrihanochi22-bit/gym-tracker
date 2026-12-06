import { useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useParams } from 'react-router';
import { getAccount, refreshSession, useAccount } from './auth';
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
import Login from './screens/Login';
import PlanDetails from './screens/PlanDetails';
import PlanEditor from './screens/PlanEditor';
import PlanRun from './screens/PlanRun';
import Plans from './screens/Plans';
import { startSync } from './sync';

/** Remount the exercise screen per exercise, so "next exercise" in a saved workout starts with a fresh form. */
function ExerciseRoute() {
  const { exerciseId } = useParams();
  return <ExerciseScreen key={exerciseId} />;
}

/** Each new screen starts at the top (moving between exercises of a saved workout kept the old scroll). */
function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export default function App() {
  const account = useAccount();
  // On first load without a cached account, wait for the session check (it also completes the Google redirect).
  const [checking, setChecking] = useState(() => getAccount() === null);

  useEffect(() => {
    void refreshSession().finally(() => setChecking(false));
  }, []);

  useEffect(() => {
    if (account) startSync();
  }, [account]);

  if (!account) {
    return checking ? <main className="login" aria-busy="true" /> : <Login />;
  }

  return (
    <div className="app">
      <ScrollToTop />
      <OfflineBanner />
      <ActiveWorkoutBar />
      <main className="content">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/region/:regionId" element={<RegionScreen />} />
          <Route path="/region/:regionId/:muscleId" element={<MuscleScreen />} />
          <Route path="/exercise/:exerciseId" element={<ExerciseRoute />} />
          <Route path="/plans" element={<Plans />} />
          <Route path="/plans/new" element={<PlanEditor />} />
          <Route path="/plans/:planId" element={<PlanDetails />} />
          <Route path="/plans/:planId/edit" element={<PlanEditor key="edit" />} />
          <Route path="/run" element={<PlanRun />} />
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
