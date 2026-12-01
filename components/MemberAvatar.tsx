import React, { useState, useEffect } from 'react';
import { User } from 'lucide-react';

interface MemberAvatarProps {
  src?: string;
  name?: string;
  className?: string;
  iconClassName?: string;
}

export const MemberAvatar: React.FC<MemberAvatarProps> = ({
  src,
  name = '',
  className = 'w-10 h-10 rounded-full',
  iconClassName = 'w-5 h-5',
}) => {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [src]);

  const isInvalidOrExternalPlaceholder =
    !src || src.trim() === '' || src.includes('picsum.photos');

  if (isInvalidOrExternalPlaceholder || hasError) {
    const initial = name.trim().slice(0, 1);
    return (
      <div
        className={`${className} bg-slate-100 text-[#073763] flex items-center justify-center font-bold select-none shrink-0 border border-slate-200`}
        aria-label={name || '회원 프로필'}
      >
        {initial ? (
          <span className="text-xs leading-none">{initial}</span>
        ) : (
          <User className={iconClassName} />
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={name || '회원 프로필'}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={`${className} object-cover shrink-0 bg-slate-100`}
    />
  );
};
