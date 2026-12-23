
import React, { useState } from 'react';
import { Member } from '../types';
import { normalizeMemberStatus } from '../utils/accounting';

interface Props {
  members: Member[];
  selectedIds: string[];
  onToggle: (id: string) => void;
  maxSelection?: number;
}

export const MemberSelector: React.FC<Props> = ({ members, selectedIds, onToggle, maxSelection }) => {
  const [search, setSearch] = useState('');

  const filtered = members.filter(m => 
    m.name.toLowerCase().includes(search.toLowerCase()) || 
    m.phone.includes(search)
  );

  return (
    <div className="flex flex-col h-full bg-white">
      <div className="sticky top-0 bg-white z-10 border-b">
        <input 
          type="text"
          placeholder="회원 검색..."
          className="w-full p-3 outline-none focus:bg-gray-50 text-sm"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <div className="flex-1 overflow-y-auto p-2.5 sm:p-3">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {filtered.map(member => {
            const isSelected = selectedIds.includes(member.id);
            return (
              <button
                key={member.id}
                onClick={() => onToggle(member.id)}
                disabled={!isSelected && maxSelection !== undefined && selectedIds.length >= maxSelection}
                className={`flex items-center p-2.5 min-h-[48px] rounded-xl transition-all border text-left ${
                  isSelected 
                    ? 'bg-[#073763]/10 border-[#073763]/30 shadow-sm ring-1 ring-[#073763]/10' 
                    : 'bg-white border-gray-100 hover:border-gray-200'
                }`}
              >
                <div className="relative shrink-0">
                  {member.photo && !member.photo.includes('picsum.photos') ? (
                    <img 
                      src={member.photo} 
                      alt={member.name}
                      referrerPolicy="no-referrer"
                      className="w-8 h-8 rounded-full object-cover border border-gray-100" 
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-slate-100 text-[#073763] flex items-center justify-center text-xs font-bold border border-gray-200">
                      {member.name.slice(0, 1)}
                    </div>
                  )}
                  {isSelected && (
                    <div className="absolute -top-1 -right-1 bg-[#073763] text-white rounded-full w-4 h-4 flex items-center justify-center border border-white shadow-sm">
                      <span className="text-[9px] font-bold">✓</span>
                    </div>
                  )}
                </div>
                <div className="ml-2 flex-1 min-w-0">
                  <div className={`font-bold text-xs truncate ${isSelected ? 'text-[#073763]' : 'text-gray-700'}`}>
                    {member.name}
                  </div>
                  <div className="text-[10px] text-gray-400 font-medium truncate flex items-center gap-1">
                    <span>{member.position}</span>
                    {normalizeMemberStatus(member.status) === 'paused' && (
                      <span className="text-amber-600 font-bold">· 준회원</span>
                    )}
                    {normalizeMemberStatus(member.status) === 'withdrawn' && (
                      <span className="text-slate-500 font-bold">· 탈퇴</span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
        {filtered.length === 0 && (
          <div className="text-center py-10 text-gray-400 text-xs font-medium">
            검색 결과가 없습니다.
          </div>
        )}
      </div>
    </div>
  );
};
