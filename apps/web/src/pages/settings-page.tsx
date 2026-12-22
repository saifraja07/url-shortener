import { PasswordForm } from '../features/settings/components/password-form';
import { ProfileForm } from '../features/settings/components/profile-form';
import { DeleteAccountSection } from '../features/settings/components/delete-account-section';
import { SessionsList } from '../features/settings/components/sessions-list';
import { SettingsSection } from '../features/settings/components/settings-section';
import { useCurrentUser } from '../features/auth/hooks/use-current-user';
import { AppLayout } from '../layouts/app-layout';

export function SettingsPage() {
  const currentUser = useCurrentUser();
  const user = currentUser.data;

  return (
    <AppLayout>
      <div className="space-y-6 pt-4">
        <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
        {user && (
          <>
            <SettingsSection
              title="Profile"
              description="How your account appears, and the email you sign in with."
            >
              <ProfileForm user={user} />
            </SettingsSection>
            <SettingsSection
              title="Password"
              description="Changing it signs you out everywhere else."
            >
              <PasswordForm />
            </SettingsSection>
            <SettingsSection
              title="Devices"
              description="Where you are signed in. Sign out any device you don't recognise."
            >
              <SessionsList />
            </SettingsSection>
            <SettingsSection
              title="Delete account"
              description="Permanently remove your account and everything in it."
              danger
            >
              <DeleteAccountSection />
            </SettingsSection>
          </>
        )}
      </div>
    </AppLayout>
  );
}
