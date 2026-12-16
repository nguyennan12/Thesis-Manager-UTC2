'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@/stores/use-auth-store';
import { authService } from '@/services/auth.service';
import { safeStorage } from '@/lib/storage';
import { getErrorMessage } from '@/lib/error-message';

export function SessionBoundary({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.user);
  const setAuth = useAuthStore((state) => state.setAuth);
  const [canRestore, setCanRestore] = useState(false);

  useEffect(() => {
    if (user) return;
    if (!safeStorage.getItem('access_token')) {
      router.replace('/login');
      return;
    }
    setCanRestore(true);
  }, [user, router]);

  const session = useQuery({
    queryKey: ['auth-session'],
    enabled: canRestore && !user,
    retry: false,
    staleTime: 0,
    queryFn: async () => {
      const profile = await authService.getMe();
      // The API interceptor may have refreshed the access token during this request.
      const token = safeStorage.getItem('access_token');
      if (!token) throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
      setAuth(profile, token);
      queryClient.setQueryData(['auth-me'], profile);
      return profile;
    },
  });

  if (!user) {
    return <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      {session.isError ? <div role="alert" className="max-w-md rounded-lg border bg-white p-6 text-center text-sm">
        <p className="font-semibold">Không thể khôi phục phiên đăng nhập</p>
        <p className="mt-2 text-slate-600">{getErrorMessage(session.error, 'Không tải được thông tin tài khoản. Vui lòng thử lại.')}</p>
        <div className="mt-4 flex justify-center gap-3">
          <button onClick={() => session.refetch()} className="rounded bg-blue-600 px-4 py-2 text-white">Thử lại</button>
          <button onClick={() => { useAuthStore.getState().clearAuth(); router.replace('/login'); }} className="rounded border px-4 py-2">Đăng nhập lại</button>
        </div>
      </div> : <p role="status" className="text-sm text-slate-500">Đang khôi phục phiên đăng nhập...</p>}
    </div>;
  }

  return children;
}
