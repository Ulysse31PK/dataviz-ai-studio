'use client';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/hooks/use-auth';
import apiClient from '@/lib/api';
import { useMutation } from '@tanstack/react-query';
import { Settings, Shield, User } from 'lucide-react';
import { useEffect, useState } from 'react';

export default function SettingsPage() {
  const { user } = useAuth();

  const [name, setName] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [profileSuccess, setProfileSuccess] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState('');
  const [profileError, setProfileError] = useState('');
  const [passwordError, setPasswordError] = useState('');

  useEffect(() => {
    if (user?.name) setName(user.name);
  }, [user?.name]);

  const profileMutation = useMutation({
    mutationFn: () => apiClient.patch('/users/me', { name }),
    onSuccess: () => {
      setProfileSuccess('Profil mis à jour');
      setProfileError('');
      setTimeout(() => setProfileSuccess(''), 3000);
    },
    onError: () => {
      setProfileError('Erreur lors de la mise à jour');
      setProfileSuccess('');
    },
  });

  const passwordMutation = useMutation({
    mutationFn: () =>
      apiClient.post('/users/me/change-password', {
        currentPassword,
        newPassword,
      }),
    onSuccess: () => {
      setPasswordSuccess('Mot de passe modifié');
      setPasswordError('');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setTimeout(() => setPasswordSuccess(''), 3000);
    },
    onError: () => {
      setPasswordError('Mot de passe actuel incorrect');
      setPasswordSuccess('');
    },
  });

  const handlePasswordChange = () => {
    if (newPassword !== confirmPassword) {
      setPasswordError('Les mots de passe ne correspondent pas');
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError('Le mot de passe doit faire au moins 8 caractères');
      return;
    }
    setPasswordError('');
    passwordMutation.mutate();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Paramètres</h1>
        <p className="text-muted-foreground">Gérez votre compte et vos préférences</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <User className="h-5 w-5" />
            Profil
          </CardTitle>
          <CardDescription>Informations personnelles</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1">
            <Label htmlFor="email">Email</Label>
            <Input id="email" value={user?.email ?? ''} disabled />
          </div>
          <div className="space-y-1">
            <Label htmlFor="name">Nom complet</Label>
            <Input
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Votre nom"
            />
          </div>
          {profileSuccess && <p className="text-sm text-green-600">{profileSuccess}</p>}
          {profileError && <p className="text-sm text-destructive">{profileError}</p>}
          <Button
            onClick={() => profileMutation.mutate()}
            disabled={!name.trim() || profileMutation.isPending}
          >
            {profileMutation.isPending ? 'Enregistrement...' : 'Enregistrer'}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="h-5 w-5" />
            Sécurité
          </CardTitle>
          <CardDescription>Modifier votre mot de passe</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1">
            <Label htmlFor="current-password">Mot de passe actuel</Label>
            <Input
              id="current-password"
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="new-password">Nouveau mot de passe</Label>
            <Input
              id="new-password"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="confirm-password">Confirmer le mot de passe</Label>
            <Input
              id="confirm-password"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          </div>
          {passwordSuccess && <p className="text-sm text-green-600">{passwordSuccess}</p>}
          {passwordError && <p className="text-sm text-destructive">{passwordError}</p>}
          <Button
            onClick={handlePasswordChange}
            disabled={!currentPassword || !newPassword || !confirmPassword || passwordMutation.isPending}
          >
            {passwordMutation.isPending ? 'Modification...' : 'Modifier le mot de passe'}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
