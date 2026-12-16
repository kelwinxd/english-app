import { lazy, Suspense } from 'react';
import { createBrowserRouter } from 'react-router-dom';
import { Home } from '@/pages/Home';
import { Conversar } from '@/pages/Conversar';
import { Jogar } from '@/pages/Jogar';
import { Aprender } from '@/pages/Aprender';
import { Flashcards } from '@/pages/Flashcards';

// Teste do personagem 3D: só em desenvolvimento. O import fica dentro da condição
// para o build de produção (e o cache do PWA) não incluir a página nem o three.js.
const TesteLeo = import.meta.env.DEV ? lazy(() => import('@/pages/TesteLeo')) : null;

export const router = createBrowserRouter([
  {
    path: '/',
    element: <Home />,
  },
  {
    path: '/conversar',
    element: <Conversar />,
  },
  {
    path: '/jogar',
    element: <Jogar />,
  },
  {
    path: '/aprender',
    element: <Aprender />,
  },
  {
    path: '/flashcards',
    element: <Flashcards />,
  },
  ...(TesteLeo
    ? [
        {
          path: '/teste-leo',
          element: (
            <Suspense fallback={null}>
              <TesteLeo />
            </Suspense>
          ),
        },
      ]
    : []),
]);
