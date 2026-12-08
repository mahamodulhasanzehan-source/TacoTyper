import React, { useEffect, useState } from 'react';
import type { User, FriendRequest } from '../../services/firebase';
import {
  fetchActiveUsers,
  sendFriendRequest,
  getFriendRequests,
  acceptFriendRequest,
} from '../../services/firebase';
import { RandomReveal, RandomText } from './Visuals';

export interface FriendsModalProps {
  onClose: () => void;
  currentUser: User;
}

export const FriendsModal: React.FC<FriendsModalProps> = ({ onClose, currentUser }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [allUsers, setAllUsers] = useState<
    { uid: string; username: string; isFriend: boolean; hasPending: boolean }[]
  >([]);
  const [requests, setRequests] = useState<FriendRequest[]>([]);
  const [activeTab, setActiveTab] = useState<'search' | 'requests'>('search');
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    const reqs = await getFriendRequests(currentUser.uid);
    setRequests(reqs);
    const users = await fetchActiveUsers(currentUser.uid);
    setAllUsers(users);
    setLoading(false);
  };

  const handleSendRequest = async (toUid: string) => {
    const success = await sendFriendRequest(currentUser.uid, toUid);
    if (success) {
      setFeedback('Request Sent!');
      setAllUsers((prev) => prev.map((u) => (u.uid === toUid ? { ...u, hasPending: true } : u)));
    } else {
      setFeedback('Failed to send.');
    }
    setTimeout(() => setFeedback(null), 2000);
  };

  const handleAccept = async (fromUid: string) => {
    await acceptFriendRequest(currentUser.uid, fromUid);
    setRequests((prev) => prev.filter((r) => r.from !== fromUid));
    setAllUsers((prev) => prev.map((u) => (u.uid === fromUid ? { ...u, isFriend: true } : u)));
    setFeedback('New Friend Added!');
    setTimeout(() => setFeedback(null), 2000);
  };

  const filteredUsers = allUsers.filter((u) => u.username.toLowerCase().includes(searchTerm.toLowerCase()));

  return (
    <div className="absolute top-0 left-0 w-full h-full bg-black/95 z-[250] flex items-center justify-center p-4">
      <RandomReveal className="bg-[#111] border-4 border-white p-6 md:p-8 w-full max-w-md flex flex-col gap-6 h-[500px]">
        <div className="flex justify-between items-center mb-2">
          <h2 className="text-xl md:text-2xl text-[#f4b400]">
            <RandomText text="Social Kitchen" />
          </h2>
          <button onClick={onClose} className="text-red-500 text-xl font-bold">
            X
          </button>
        </div>

        <div className="flex gap-4 border-b border-[#333] pb-2">
          <button
            onClick={() => setActiveTab('search')}
            className={`text-xs pb-1 transition-colors ${
              activeTab === 'search' ? 'text-white border-b-2 border-white' : 'text-[#555] hover:text-[#888]'
            }`}
          >
            FIND CHEFS
          </button>
          <button
            onClick={() => setActiveTab('requests')}
            className={`text-xs pb-1 transition-colors relative ${
              activeTab === 'requests' ? 'text-white border-b-2 border-white' : 'text-[#555] hover:text-[#888]'
            }`}
          >
            REQUESTS
            {requests.length > 0 && (
              <span className="absolute -top-2 -right-3 bg-red-500 text-white rounded-full w-4 h-4 flex items-center justify-center text-[8px] animate-bounce">
                {requests.length}
              </span>
            )}
          </button>
        </div>

        {feedback && <div className="text-center text-[#57a863] text-xs animate-pulse">{feedback}</div>}

        {activeTab === 'search' && (
          <div className="flex flex-col gap-4 flex-1 overflow-hidden">
            <div className="flex gap-2">
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Filter by Name..."
                className="bg-[#000] border border-[#555] p-2 flex-1 text-white text-xs outline-none focus:border-[#f4b400]"
                autoFocus
              />
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 custom-scrollbar">
              {loading ? (
                <div className="text-center text-[#555] text-xs mt-4">Loading Chefs...</div>
              ) : filteredUsers.length === 0 ? (
                <div className="text-center text-[#555] text-xs mt-4">No chefs found matching "{searchTerm}".</div>
              ) : (
                filteredUsers.map((user) => (
                  <RandomReveal
                    key={user.uid}
                    distance={50}
                    className="flex justify-between items-center bg-[#1a1a1a] p-3 border border-[#333]"
                  >
                    <div className="flex flex-col">
                      <span className="text-xs text-white font-bold">{user.username}</span>
                      <span className="text-[8px] text-[#666]">Chef</span>
                    </div>
                    {user.isFriend ? (
                      <span className="text-[#57a863] text-[10px]">Friends ✓</span>
                    ) : user.hasPending ? (
                      <span className="text-[#aaa] text-[10px]">Pending...</span>
                    ) : (
                      <button
                        onClick={() => handleSendRequest(user.uid)}
                        className="bg-[#222] hover:bg-[#333] border border-[#555] rounded-full w-6 h-6 flex items-center justify-center text-[#f4b400] transition-colors"
                        title="Add Friend"
                      >
                        +
                      </button>
                    )}
                  </RandomReveal>
                ))
              )}
            </div>
          </div>
        )}

        {activeTab === 'requests' && (
          <div className="flex flex-col gap-2 flex-1 overflow-y-auto custom-scrollbar">
            {requests.length === 0 ? (
              <div className="text-center text-[#555] text-xs mt-10">No pending requests.</div>
            ) : (
              requests.map((req, idx) => (
                <RandomReveal
                  key={idx}
                  className="flex justify-between items-center bg-[#1a1a1a] p-3 border border-[#333]"
                >
                  <div className="flex flex-col">
                    <span className="text-xs text-white font-bold">{req.fromName}</span>
                    <span className="text-[8px] text-[#f4b400]">Wants to connect</span>
                  </div>
                  <button
                    onClick={() => handleAccept(req.from)}
                    className="bg-[#57a863] text-black text-[10px] px-3 py-1 border border-white hover:brightness-110"
                  >
                    ACCEPT
                  </button>
                </RandomReveal>
              ))
            )}
          </div>
        )}
      </RandomReveal>
    </div>
  );
};
