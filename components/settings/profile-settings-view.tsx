'use client'

import { useState } from 'react'
import { Edit2, Check, User } from 'lucide-react'
import { ProfileSettingsForm } from './profile-settings-form'

interface Profile {
  user_id: string
  full_name?: string
}

interface ProfileSettingsViewProps {
  profile: Profile | null
  onUpdate?: () => void
}

/**
 * 👤 Profile Settings View - Meta-Level 2026 UX
 * Shows saved data in view mode, with Edit button to switch to edit mode
 * Feels like a profile page, not a form
 */
export function ProfileSettingsView({ profile, onUpdate }: ProfileSettingsViewProps) {
  const [isEditing, setIsEditing] = useState(false)
  const [justSaved, setJustSaved] = useState(false)

  const handleSave = () => {
    setJustSaved(true)
    setIsEditing(false)
    setTimeout(() => setJustSaved(false), 3000) // Hide after 3 seconds
    onUpdate?.()
  }

  // If editing, show the form
  if (isEditing) {
    return (
      <ProfileSettingsForm 
        profile={profile} 
        onSave={handleSave}
        onCancel={() => setIsEditing(false)}
      />
    )
  }

  return (
    <div className="space-y-6">
      {/* Edit Button - Top Right */}
      <div className="flex justify-end mb-4">
        <button
          onClick={() => setIsEditing(true)}
          className="btn-primary gap-2"
        >
          <Edit2 className="w-4 h-4" />
          Edit
        </button>
      </div>

      {/* Success Message */}
      {justSaved && (
        <div className="bg-green-50 border-2 border-green-200 rounded-lg p-4 flex items-center gap-3 transition-all duration-300">
          <div className="w-8 h-8 bg-green-500 rounded-full flex items-center justify-center">
            <Check className="w-5 h-5 text-white" />
          </div>
          <div>
            <p className="font-medium text-green-900">Settings saved successfully!</p>
            <p className="text-sm text-green-700">Your information has been updated.</p>
          </div>
        </div>
      )}

      {/* Profile Information - View Mode */}
      <div>
        <h2 className="section-title mb-4 flex items-center gap-2">
          <User className="w-5 h-5 text-gray-600" />
          Profile Information
        </h2>
        
        <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
          <div className="space-y-3">
            <div>
              <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">
                Full Name
              </p>
              <p className="text-base text-gray-900 font-medium">
                {profile?.full_name || (
                  <span className="text-gray-400 italic">Not set</span>
                )}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
