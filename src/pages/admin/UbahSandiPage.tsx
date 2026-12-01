import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { KeyRound } from 'lucide-react';
import { Button, Card, Input, SectionHeader } from '@/components/shared';
import { useAuthStore } from '@/stores/auth.store';
import { useToastStore } from '@/stores/toast.store';

export const UbahSandiPage: React.FC = () => {
  const navigate = useNavigate();
  const { adminSession, changeAdminPassword } = useAuthStore();
  const showToast = useToastStore((s) => s.showToast);

  const [oldPass, setOldPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isMatch = newPass.length >= 6 && newPass === confirmPass;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isMatch) {
      setError('Pastikan kata sandi baru minimal 6 karakter dan cocok dengan konfirmasi.');
      return;
    }
    setLoading(true);
    try {
      const res = await changeAdminPassword(oldPass, newPass);
      if (!res.ok) {
        setError(res.error ?? 'Gagal mengubah kata sandi.');
      } else {
        showToast({
          type: 'success',
          title: 'Kata Sandi Diperbarui',
          description: 'Kata sandi akun Anda berhasil diubah.',
        });
        navigate('/admin', { replace: true });
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <SectionHeader
        title="Ubah Kata Sandi"
        description={
          adminSession?.must_change_password
            ? 'Demi keamanan, Anda wajib mengganti kata sandi pada login pertama sebelum melanjutkan.'
            : 'Perbarui kata sandi akun pengurus Anda secara berkala.'
        }
      />

      <Card className="p-6">
        {error && (
          <div className="mb-4 rounded-base border border-critical/30 bg-critical-bg px-3.5 py-2.5 text-xs font-semibold text-critical-text">
            {error}
          </div>
        )}
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Kata Sandi Saat Ini"
            type="password"
            requiredMark
            value={oldPass}
            onChange={(e) => setOldPass(e.target.value)}
          />
          <Input
            label="Kata Sandi Baru"
            type="password"
            requiredMark
            value={newPass}
            onChange={(e) => setNewPass(e.target.value)}
            validationState={
              newPass.length === 0
                ? 'neutral'
                : newPass.length >= 6
                  ? 'valid'
                  : 'invalid'
            }
            validationMessage={
              newPass.length === 0
                ? 'Minimal 6 karakter'
                : newPass.length >= 6
                  ? 'Panjang sandi memenuhi syarat'
                  : 'Minimal 6 karakter'
            }
          />
          <Input
            label="Konfirmasi Kata Sandi Baru"
            type="password"
            requiredMark
            value={confirmPass}
            onChange={(e) => setConfirmPass(e.target.value)}
            validationState={
              confirmPass.length === 0
                ? 'neutral'
                : newPass === confirmPass
                  ? 'valid'
                  : 'invalid'
            }
            validationMessage={
              confirmPass.length === 0
                ? undefined
                : newPass === confirmPass
                  ? 'Konfirmasi kata sandi cocok'
                  : 'Konfirmasi tidak sama'
            }
          />

          <div className="flex justify-end gap-2 pt-2">
            {!adminSession?.must_change_password && (
              <Button variant="ghost" onClick={() => navigate('/admin')}>
                Batal
              </Button>
            )}
            <Button
              type="submit"
              loading={loading}
              disabled={!oldPass || !isMatch}
              leftIcon={<KeyRound className="h-4 w-4" />}
            >
              Simpan Kata Sandi
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
};
