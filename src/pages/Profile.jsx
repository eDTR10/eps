import React, { useRef, useState } from 'react';
import Sidebar from '../components/layout/Sidebar.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { apiChangePassword, apiUpdateProfile } from '../utils/adminApi.js';

const MAX_AVATAR_FILE_SIZE = 8 * 1024 * 1024;
const MAX_AVATAR_DATA_URL_LENGTH = 1_400_000;

function resizeProfilePicture(file) {
  return new Promise((resolve, reject) => {
    const imageUrl = URL.createObjectURL(file);
    const image = new Image();
    const cleanup = () => URL.revokeObjectURL(imageUrl);

    image.onerror = () => {
      cleanup();
      reject(new Error('Could not read this image. Choose a PNG, JPEG, or WebP file.'));
    };
    image.onload = () => {
      try {
        const scale = Math.min(1, 512 / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Image processing is unavailable in this browser.');
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        if (dataUrl.length > MAX_AVATAR_DATA_URL_LENGTH) {
          throw new Error('The processed image is too large. Choose a smaller picture.');
        }
        cleanup();
        resolve(dataUrl);
      } catch (error) {
        cleanup();
        reject(error);
      }
    };
    image.src = imageUrl;
  });
}

function profileInitials(name, role) {
  const words = String(name || role || 'User').trim().split(/\s+/).filter(Boolean);
  return words.slice(0, 2).map((word) => word[0]).join('').toUpperCase();
}

function profileFromUser(user) {
  return {
    roleName: user?.roleName || '',
    address: user?.address || '',
    profilePicture: user?.profilePicture || ''
  };
}

export default function Profile() {
  const { user, setUser } = useAuth();
  const avatarInputRef = useRef(null);
  const [profileDraft, setProfileDraft] = useState(null);
  const profile = profileDraft || profileFromUser(user);
  const [profileError, setProfileError] = useState('');
  const [profileMessage, setProfileMessage] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [processingAvatar, setProcessingAvatar] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [passwordMessage, setPasswordMessage] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);

  const updateProfile = (patch) => setProfileDraft((current) => ({
    ...(current || profileFromUser(user)),
    ...patch
  }));

  const handleAvatarChange = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setProfileError('');
    setProfileMessage('');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setProfileError('Choose a PNG, JPEG, or WebP image.');
      return;
    }
    if (file.size > MAX_AVATAR_FILE_SIZE) {
      setProfileError('Choose an image smaller than 8 MB.');
      return;
    }

    setProcessingAvatar(true);
    try {
      const profilePicture = await resizeProfilePicture(file);
      updateProfile({ profilePicture });
    } catch (error) {
      setProfileError(error.message);
    } finally {
      setProcessingAvatar(false);
    }
  };

  const saveProfile = async (event) => {
    event.preventDefault();
    setProfileError('');
    setProfileMessage('');
    setSavingProfile(true);
    try {
      const { user: freshUser } = await apiUpdateProfile(profile);
      setUser(freshUser);
      setProfileDraft(null);
      setProfileMessage('Your profile was saved.');
    } catch (error) {
      setProfileError(error.message);
    } finally {
      setSavingProfile(false);
    }
  };

  const changePassword = async (event) => {
    event.preventDefault();
    setPasswordError('');
    setPasswordMessage('');
    if (newPassword.length < 8) {
      setPasswordError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('The new passwords do not match.');
      return;
    }

    setChangingPassword(true);
    try {
      const { user: freshUser } = await apiChangePassword(currentPassword, newPassword);
      setUser(freshUser);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordMessage('Your password was changed.');
    } catch (error) {
      setPasswordError(error.message);
    } finally {
      setChangingPassword(false);
    }
  };

  const initials = profileInitials(profile.roleName, user?.role);

  return (
    <div className="db-body profile-page">
      <Sidebar />
      <main className="db-main profile-main">
        <h1 className="profile-page-title">Account Profile</h1>

        <section className="profile-hero-card">
          <div className="profile-hero-left">
            <div className="profile-avatar-area">
              <div className="profile-avatar-large">
                {profile.profilePicture
                  ? <img src={profile.profilePicture} alt={`${profile.roleName || 'Account'} profile`} />
                  : initials}
              </div>
              <button
                type="button"
                className="profile-photo-button"
                disabled={processingAvatar || savingProfile}
                onClick={() => avatarInputRef.current?.click()}
              >
                {processingAvatar ? 'Processing…' : profile.profilePicture ? 'Change photo' : 'Upload photo'}
              </button>
              {profile.profilePicture && (
                <button
                  type="button"
                  className="profile-photo-remove"
                  disabled={processingAvatar || savingProfile}
                  onClick={() => updateProfile({ profilePicture: '' })}
                >
                  Remove
                </button>
              )}
              <input
                ref={avatarInputRef}
                className="profile-file-input"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleAvatarChange}
              />
            </div>
            <div className="profile-hero-info">
              <h2>{profile.roleName || 'Account name'}</h2>
              <p>{user?.email} &bull; {user?.role}</p>
            </div>
          </div>
          <p className="profile-photo-hint">PNG, JPEG, or WebP. Images are resized before saving.</p>
        </section>

        <div className="profile-content-grid">
          <section className="profile-card">
            <div className="profile-card-header">
              <div>
                <span className="profile-card-kicker">YOUR DETAILS</span>
                <h3>Personal information</h3>
              </div>
            </div>
            <form className="profile-form" onSubmit={saveProfile}>
              <div className="profile-form-fields">
                <div className="field-group">
                  <label htmlFor="profile-name">Full name</label>
                  <input
                    id="profile-name"
                    type="text"
                    value={profile.roleName}
                    maxLength={120}
                    autoComplete="name"
                    required
                    onChange={(event) => updateProfile({ roleName: event.target.value })}
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="profile-address">Address <span className="profile-optional">(optional)</span></label>
                  <textarea
                    id="profile-address"
                    value={profile.address}
                    maxLength={500}
                    autoComplete="street-address"
                    rows={3}
                    onChange={(event) => updateProfile({ address: event.target.value })}
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="profile-role">Position / Role</label>
                  <input id="profile-role" type="text" value={user?.role || ''} readOnly />
                </div>
                <div className="field-group">
                  <label htmlFor="profile-office">Assigned Office</label>
                  <input id="profile-office" type="text" value={user?.office || ''} readOnly />
                </div>
              </div>
              {profileError && <p className="profile-feedback is-error" role="alert">{profileError}</p>}
              {profileMessage && <p className="profile-feedback" role="status">{profileMessage}</p>}
              <div className="profile-form-actions">
                <button type="submit" className="profile-submit-button" disabled={savingProfile || processingAvatar}>
                  {savingProfile ? 'Saving…' : 'Save Profile'}
                </button>
              </div>
            </form>
          </section>

          <section className="profile-card">
            <div className="profile-card-header">
              <div>
                <span className="profile-card-kicker">ACCOUNT SECURITY</span>
                <h3>Change password</h3>
              </div>
            </div>
            <form className="profile-form" onSubmit={changePassword}>
              <div className="profile-form-fields">
                <div className="field-group">
                  <label htmlFor="current-password">Current password</label>
                  <input
                    id="current-password"
                    type="password"
                    value={currentPassword}
                    autoComplete="current-password"
                    required
                    onChange={(event) => setCurrentPassword(event.target.value)}
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="new-password">New password <span className="profile-optional">(minimum 8 characters)</span></label>
                  <input
                    id="new-password"
                    type="password"
                    value={newPassword}
                    autoComplete="new-password"
                    minLength={8}
                    required
                    onChange={(event) => setNewPassword(event.target.value)}
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="confirm-password">Confirm new password</label>
                  <input
                    id="confirm-password"
                    type="password"
                    value={confirmPassword}
                    autoComplete="new-password"
                    minLength={8}
                    required
                    onChange={(event) => setConfirmPassword(event.target.value)}
                  />
                </div>
              </div>
              {passwordError && <p className="profile-feedback is-error" role="alert">{passwordError}</p>}
              {passwordMessage && <p className="profile-feedback" role="status">{passwordMessage}</p>}
              <div className="profile-form-actions">
                <button type="submit" className="profile-submit-button" disabled={changingPassword}>
                  {changingPassword ? 'Changing…' : 'Change Password'}
                </button>
              </div>
            </form>
          </section>
        </div>
      </main>
    </div>
  );
}
