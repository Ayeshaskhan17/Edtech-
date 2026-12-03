import React from 'react';
import logo from './assets/edulink.png';

// Both placements show a cropped viewport into the same 1024px source artwork.
export function Brand({ full = false }) {
  return <svg className={full ? 'full-logo' : 'brand-emblem'}
    viewBox={full ? '190 162 650 704' : '237 167 550 498'}
    role={full ? 'img' : undefined} aria-label={full ? 'EDULINK — Empowering Learning' : undefined}
    aria-hidden={full ? undefined : true}>
    <image href={logo} width="1024" height="1024"/>
  </svg>;
}

export function BrandLink({ href, mobile = false }) {
  return <a href={href} className={mobile ? 'brand mobile-brand' : 'brand'}><Brand/>EDULINK</a>;
}
