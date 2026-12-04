"use client";
export default function WorkspaceError({ reset }: { reset: () => void }) { return <div className="empty-state" role="alert"><h2>This page could not be loaded.</h2><p>Please try again. Your saved data has not been changed.</p><button className="button primary" onClick={reset}>Try again</button></div>; }
