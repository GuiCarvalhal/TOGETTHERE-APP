import React from 'react';
import { Navigate, useParams } from 'react-router-dom';

// The idea board now lives inside the Agente page (plan/intelligence layer).
// This route is kept only so older deep links and bookmarks still land on it.
export default function GatheringInspiration() {
  const { id } = useParams();
  return <Navigate to={`/gathering/${id}/agent?tab=ideas`} replace />;
}