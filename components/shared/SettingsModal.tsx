import React, { useState } from 'react';
import { resetGlobalGameStats } from '../../services/firebase';
import { useSettings } from '../../contexts/SettingsContext';
import { RandomReveal, RandomText } from './Visuals';

export interface SettingsModalProps {
  onClose: () => void;
  username: string | null;
  onUpdateUsername: (name: string) => void;
  onLogout?: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  onClose,
  username,
  onUpdateUsername,
  onLogout,
}) => {
  const { settings, updateSettings, isAdmin, setIsAdmin } = useSettings();
  const [passwordInput, setPasswordInput] = useState('');
  const [editName, setEditName] = useState(username || '');
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  const handleAdminLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordInput === 'tacos') {
      setIsAdmin(true);
      setPasswordInput('');
    } else {
      alert('Wrong password, Chef!');
    }
  };

  const handleSaveName = () => {
    if (editName.trim().length > 0) {
      onUpdateUsername(editName.trim());
      alert('Name updated!');
    }
  };

  const handleResetPopularity = async () => {
    if (window.confirm('Are you sure you want to reset all game play counts? This cannot be undone.')) {
      const success = await resetGlobalGameStats();
      if (success) {
        alert('Game popularity has been reset!');
        window.location.reload();
      } else {
        alert('Failed to reset popularity.');
      }
    }
  };

  return (
    <div className="absolute top-0 left-0 w-full h-full bg-black/95 z-[250] flex items-center justify-center p-4">
      <RandomReveal className="bg-[#111] border-4 border-white p-6 md:p-8 w-full max-w-md flex flex-col gap-6 h-[80vh] overflow-y-auto custom-scrollbar">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-2xl text-[#f4b400]">
            <RandomText text="Settings" />
          </h2>
          <button onClick={onClose} className="text-red-500 text-xl font-bold">
            X
          </button>
        </div>

        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2 border-b border-[#333] pb-4">
            <label className="text-sm">Player Name</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                maxLength={12}
                className="bg-black border border-[#555] flex-1 p-2 text-xs text-white outline-none focus:border-[#f4b400]"
                placeholder="Your Name"
              />
              <button
                onClick={handleSaveName}
                className="bg-[#333] text-white text-xs px-3 border border-[#555] hover:bg-[#555]"
              >
                SAVE
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-2 pb-4 border-b border-[#333]">
            <div className="flex justify-between items-center">
              <label className="text-sm">Animation Speed</label>
              <span className="text-xs text-[#f4b400] font-bold">{settings.animDuration}s</span>
            </div>
            <input
              type="range"
              min="0"
              max="6"
              step="0.5"
              value={settings.animDuration}
              onChange={(e) => updateSettings({ animDuration: Number(e.target.value) })}
              className="w-full accent-[#e55934] h-2 bg-[#333] rounded-lg appearance-none cursor-pointer"
            />
            <div className="flex justify-between text-[10px] text-[#555]">
              <span>Instant</span>
              <span>Slow</span>
            </div>
          </div>

          <label className="flex items-center justify-between cursor-pointer group hover:bg-[#222] p-2 rounded">
            <div className="flex flex-col">
              <span className="text-sm text-white">Reduced Motion</span>
              <span className="text-[10px] text-[#aaa]">Simple fades instead of chaos</span>
            </div>
            <input
              type="checkbox"
              checked={settings.reducedMotion}
              onChange={(e) => updateSettings({ reducedMotion: e.target.checked })}
              className="w-5 h-5 accent-[#e55934]"
            />
          </label>

          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-sm">Visual Theme</span>
              <div className="flex gap-2">
                <button
                  onClick={() => updateSettings({ theme: 'taco' })}
                  className={`text-[10px] px-3 py-2 border transition-all ${
                    settings.theme === 'taco' ? 'bg-[#e55934] border-white' : 'bg-transparent border-[#555] text-[#888]'
                  }`}
                >
                  TACO
                </button>
                <button
                  onClick={() => updateSettings({ theme: 'dark' })}
                  className={`text-[10px] px-3 py-2 border transition-all ${
                    settings.theme === 'dark' ? 'bg-white text-black border-white' : 'bg-transparent border-[#555] text-[#888]'
                  }`}
                >
                  DARK
                </button>
                <button
                  onClick={() =>
                    updateSettings({ theme: 'neon', neonColor: settings.neonColor || '#00ff00' })
                  }
                  className={`text-[10px] px-3 py-2 border transition-all font-bold ${
                    settings.theme === 'neon' ? 'border-white text-black' : 'bg-transparent border-[#555] text-[#888]'
                  }`}
                  style={{
                    backgroundColor: settings.theme === 'neon' ? settings.neonColor : 'transparent',
                    boxShadow: settings.theme === 'neon' ? `0 0 10px ${settings.neonColor}` : 'none',
                  }}
                >
                  NEON
                </button>
              </div>
            </div>

            {settings.theme === 'neon' && (
              <div className="flex items-center justify-end gap-2 animate-fade-in p-2 border border-[#333] bg-[#000]">
                <span className="text-[10px] text-[#aaa] mr-2">COLOR:</span>
                <button
                  onClick={() => updateSettings({ neonColor: '#00ffff' })}
                  className="w-6 h-6 border border-white"
                  style={{
                    backgroundColor: '#00ffff',
                    boxShadow: settings.neonColor === '#00ffff' ? '0 0 8px #00ffff' : 'none',
                  }}
                  title="Blue"
                />
                <button
                  onClick={() => updateSettings({ neonColor: '#00ff00' })}
                  className="w-6 h-6 border border-white"
                  style={{
                    backgroundColor: '#00ff00',
                    boxShadow: settings.neonColor === '#00ff00' ? '0 0 8px #00ff00' : 'none',
                  }}
                  title="Green"
                />
                <div className="relative group">
                  <input
                    type="color"
                    value={settings.neonColor}
                    onChange={(e) => updateSettings({ neonColor: e.target.value })}
                    className="w-6 h-6 p-0 border border-white cursor-pointer"
                    title="Custom"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="h-px bg-[#333] my-2"></div>

        {onLogout && (
          <div className="border-t border-[#333] pt-4">
            {!showLogoutConfirm ? (
              <button
                onClick={() => setShowLogoutConfirm(true)}
                className="w-full bg-[#333] text-[#ff2a2a] py-2 border border-[#ff2a2a] hover:bg-[#ff2a2a] hover:text-white transition-colors"
              >
                LOG OUT
              </button>
            ) : (
              <div className="flex gap-2 items-center justify-between">
                <span className="text-xs text-[#aaa]">Are you sure?</span>
                <div className="flex gap-2">
                  <button
                    onClick={onLogout}
                    className="bg-[#ff2a2a] text-white px-3 py-1 text-xs hover:brightness-110"
                  >
                    Yes
                  </button>
                  <button
                    onClick={() => setShowLogoutConfirm(false)}
                    className="bg-[#333] text-white px-3 py-1 text-xs border border-[#555]"
                  >
                    No
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="mt-auto pt-4 border-t border-[#333]">
          {isAdmin ? (
            <div className="flex flex-col gap-4">
              <div className="flex justify-between items-center">
                <span className="text-green-500 text-xs">Admin Access Active</span>
                <button
                  onClick={() => setIsAdmin(false)}
                  className="text-red-500 text-xs border border-red-500 px-2 py-1 hover:bg-red-900"
                >
                  Logout
                </button>
              </div>
              <div className="border border-green-500/30 p-3 bg-green-900/10 flex flex-col gap-2">
                <h3 className="text-green-500 text-xs font-bold mb-1">Admin Perks</h3>
                <button
                  onClick={handleResetPopularity}
                  className="bg-[#222] text-white text-[10px] py-2 border border-[#555] hover:border-green-500 transition-colors w-full"
                >
                  Reset Game Popularity
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleAdminLogin} className="flex flex-col gap-2">
              <label className="text-[10px] text-[#555] uppercase">Admin Access</label>
              <div className="flex gap-2">
                <input
                  type="password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Password"
                  className="bg-black border border-[#333] flex-1 p-2 text-xs text-white outline-none focus:border-[#f4b400]"
                />
                <button
                  type="submit"
                  className="bg-[#333] text-white text-xs px-3 border border-[#555] hover:bg-[#555]"
                >
                  Login
                </button>
              </div>
            </form>
          )}
        </div>
      </RandomReveal>
    </div>
  );
};
