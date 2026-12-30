export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      appointments: {
        Row: {
          admin_notes: string | null
          clinic_id: string
          consultation_type: string
          created_at: string
          ends_at: string
          guardian_id: string
          id: string
          idempotency_key: string | null
          insurance_name: string | null
          lgpd_consent_at: string | null
          lgpd_terms_version: string | null
          patient_id: string
          protocol: string
          reason: string | null
          source: string
          starts_at: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          clinic_id: string
          consultation_type?: string
          created_at?: string
          ends_at: string
          guardian_id: string
          id?: string
          idempotency_key?: string | null
          insurance_name?: string | null
          lgpd_consent_at?: string | null
          lgpd_terms_version?: string | null
          patient_id: string
          protocol: string
          reason?: string | null
          source?: string
          starts_at: string
          status?: string
          updated_at?: string
        }
        Update: {
          admin_notes?: string | null
          clinic_id?: string
          consultation_type?: string
          created_at?: string
          ends_at?: string
          guardian_id?: string
          id?: string
          idempotency_key?: string | null
          insurance_name?: string | null
          lgpd_consent_at?: string | null
          lgpd_terms_version?: string | null
          patient_id?: string
          protocol?: string
          reason?: string | null
          source?: string
          starts_at?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "appointments_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_guardian_id_fkey"
            columns: ["guardian_id"]
            isOneToOne: false
            referencedRelation: "guardians"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          clinic_id: string
          created_at: string
          entity: string
          entity_id: string
          id: string
          metadata: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          clinic_id: string
          created_at?: string
          entity: string
          entity_id: string
          id?: string
          metadata?: NonNullable<Json>
        }
        Update: {
          action?: string
          actor_id?: string | null
          clinic_id?: string
          created_at?: string
          entity?: string
          entity_id?: string
          id?: string
          metadata?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      availability_blocks: {
        Row: {
          all_day: boolean
          clinic_id: string
          created_at: string
          ends_at: string
          id: string
          reason: string | null
          starts_at: string
        }
        ComputedFields: never
        Insert: {
          all_day?: boolean
          clinic_id: string
          created_at?: string
          ends_at: string
          id?: string
          reason?: string | null
          starts_at: string
        }
        Update: {
          all_day?: boolean
          clinic_id?: string
          created_at?: string
          ends_at?: string
          id?: string
          reason?: string | null
          starts_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "availability_blocks_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      availability_rules: {
        Row: {
          break_end: string | null
          break_start: string | null
          clinic_id: string
          created_at: string
          day_of_week: number
          end_time: string
          id: string
          is_active: boolean
          max_daily_appointments: number | null
          start_time: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          break_end?: string | null
          break_start?: string | null
          clinic_id: string
          created_at?: string
          day_of_week: number
          end_time: string
          id?: string
          is_active?: boolean
          max_daily_appointments?: number | null
          start_time: string
          updated_at?: string
        }
        Update: {
          break_end?: string | null
          break_start?: string | null
          clinic_id?: string
          created_at?: string
          day_of_week?: number
          end_time?: string
          id?: string
          is_active?: boolean
          max_daily_appointments?: number | null
          start_time?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "availability_rules_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      clinic_availability_ticks: {
        Row: {
          clinic_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          clinic_id: string
          updated_at?: string
        }
        Update: {
          clinic_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "clinic_availability_ticks_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: true
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      clinic_insurances: {
        Row: {
          allowed_days: number[]
          clinic_id: string
          created_at: string
          id: string
          is_active: boolean
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allowed_days?: number[]
          clinic_id: string
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          allowed_days?: number[]
          clinic_id?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "clinic_insurances_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      clinics: {
        Row: {
          account_status: string
          active: boolean
          additional_addresses: NonNullable<Json>
          address: string | null
          closed_agenda_message: string
          created_at: string
          crm: string | null
          display_name: string
          id: string
          insurance_info: string | null
          logo_url: string | null
          max_advance_days: number
          min_advance_hours: number
          owner_id: string
          phone_whatsapp: string | null
          plan_id: string | null
          primary_color: string
          secondary_color: string
          slot_duration_minutes: number
          slug: string
          specialty: string
          status_reason: string | null
          success_message: string
          timezone: string
          updated_at: string
          waitlist_enabled: boolean
          welcome_message: string | null
          whatsapp_template: string
        }
        ComputedFields: never
        Insert: {
          account_status?: string
          active?: boolean
          additional_addresses?: NonNullable<Json>
          address?: string | null
          closed_agenda_message?: string
          created_at?: string
          crm?: string | null
          display_name: string
          id?: string
          insurance_info?: string | null
          logo_url?: string | null
          max_advance_days?: number
          min_advance_hours?: number
          owner_id: string
          phone_whatsapp?: string | null
          plan_id?: string | null
          primary_color?: string
          secondary_color?: string
          slot_duration_minutes?: number
          slug: string
          specialty?: string
          status_reason?: string | null
          success_message?: string
          timezone?: string
          updated_at?: string
          waitlist_enabled?: boolean
          welcome_message?: string | null
          whatsapp_template?: string
        }
        Update: {
          account_status?: string
          active?: boolean
          additional_addresses?: NonNullable<Json>
          address?: string | null
          closed_agenda_message?: string
          created_at?: string
          crm?: string | null
          display_name?: string
          id?: string
          insurance_info?: string | null
          logo_url?: string | null
          max_advance_days?: number
          min_advance_hours?: number
          owner_id?: string
          phone_whatsapp?: string | null
          plan_id?: string | null
          primary_color?: string
          secondary_color?: string
          slot_duration_minutes?: number
          slug?: string
          specialty?: string
          status_reason?: string | null
          success_message?: string
          timezone?: string
          updated_at?: string
          waitlist_enabled?: boolean
          welcome_message?: string | null
          whatsapp_template?: string
        }
        Relationships: [
          {
            foreignKeyName: "clinics_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
        ]
      }
      guardians: {
        Row: {
          clinic_id: string
          created_at: string
          email: string | null
          full_name: string
          id: string
          lgpd_consent_at: string
          phone_whatsapp: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          clinic_id: string
          created_at?: string
          email?: string | null
          full_name: string
          id?: string
          lgpd_consent_at: string
          phone_whatsapp: string
          updated_at?: string
        }
        Update: {
          clinic_id?: string
          created_at?: string
          email?: string | null
          full_name?: string
          id?: string
          lgpd_consent_at?: string
          phone_whatsapp?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "guardians_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      patients: {
        Row: {
          birth_date: string
          clinic_id: string
          created_at: string
          full_name: string
          guardian_id: string
          id: string
          notes: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          birth_date: string
          clinic_id: string
          created_at?: string
          full_name: string
          guardian_id: string
          id?: string
          notes?: string | null
          updated_at?: string
        }
        Update: {
          birth_date?: string
          clinic_id?: string
          created_at?: string
          full_name?: string
          guardian_id?: string
          id?: string
          notes?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "patients_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patients_guardian_id_fkey"
            columns: ["guardian_id"]
            isOneToOne: false
            referencedRelation: "guardians"
            referencedColumns: ["id"]
          },
        ]
      }
      plans: {
        Row: {
          created_at: string
          description: string | null
          features: NonNullable<Json>
          id: string
          max_monthly_appointments: number | null
          max_users: number | null
          name: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          features?: NonNullable<Json>
          id?: string
          max_monthly_appointments?: number | null
          max_users?: number | null
          name: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          features?: NonNullable<Json>
          id?: string
          max_monthly_appointments?: number | null
          max_users?: number | null
          name?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      platform_admins: {
        Row: {
          created_at: string
          is_active: boolean
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          is_active?: boolean
          role?: string
          user_id: string
        }
        Update: {
          created_at?: string
          is_active?: boolean
          role?: string
          user_id?: string
        }
        Relationships: []
      }
      platform_audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          id: string
          metadata: NonNullable<Json>
          reason: string | null
          target_clinic_id: string | null
          target_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          reason?: string | null
          target_clinic_id?: string | null
          target_user_id?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          reason?: string | null
          target_clinic_id?: string | null
          target_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "platform_audit_logs_target_clinic_id_fkey"
            columns: ["target_clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_settings: {
        Row: {
          allow_public_signup: boolean
          default_timezone: string
          id: number
          institutional_info: string | null
          logo_url: string | null
          product_name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allow_public_signup?: boolean
          default_timezone?: string
          id?: number
          institutional_info?: string | null
          logo_url?: string | null
          product_name?: string
          updated_at?: string
        }
        Update: {
          allow_public_signup?: boolean
          default_timezone?: string
          id?: number
          institutional_info?: string | null
          logo_url?: string | null
          product_name?: string
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          email: string | null
          full_name: string
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          full_name: string
          id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          full_name?: string
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      tenant_memberships: {
        Row: {
          clinic_id: string
          created_at: string
          id: string
          is_active: boolean
          role: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          clinic_id: string
          created_at?: string
          id?: string
          is_active?: boolean
          role?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          clinic_id?: string
          created_at?: string
          id?: string
          is_active?: boolean
          role?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenant_memberships_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      waitlist_entries: {
        Row: {
          appointment_id: string | null
          clinic_id: string
          created_at: string
          guardian_phone: string
          id: string
          insurance_name: string
          lgpd_consent_at: string
          lgpd_terms_version: string
          patient_birth_date: string
          patient_name: string
          preferred_period: string
          reason: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          appointment_id?: string | null
          clinic_id: string
          created_at?: string
          guardian_phone: string
          id?: string
          insurance_name: string
          lgpd_consent_at: string
          lgpd_terms_version: string
          patient_birth_date: string
          patient_name: string
          preferred_period?: string
          reason?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          appointment_id?: string | null
          clinic_id?: string
          created_at?: string
          guardian_phone?: string
          id?: string
          insurance_name?: string
          lgpd_consent_at?: string
          lgpd_terms_version?: string
          patient_birth_date?: string
          patient_name?: string
          preferred_period?: string
          reason?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "waitlist_entries_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "waitlist_entries_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      cancel_public_appointment_by_protocol: {
        Args: { p_clinic_slug?: string; p_protocol: string }
        Returns: {
          can_cancel: boolean
          clinic_name: string
          clinic_slug: string
          consultation_type: string
          ends_at: string
          patient_name: string
          protocol: string
          starts_at: string
          status: string
        }[]
      }
      convert_waitlist_to_appointment: {
        Args: { p_slot_start: string; p_waitlist_id: string }
        Returns: {
          appointment_id: string
          ends_at: string
          protocol: string
          starts_at: string
          status: string
        }[]
      }
      count_conflicting_appointments_for_block: {
        Args: { p_clinic_id: string; p_ends_at: string; p_starts_at: string }
        Returns: number
      }
      create_clinic_day_block: {
        Args: { p_clinic_id: string; p_date: string; p_reason?: string }
        Returns: string
      }
      create_clinic_onboarding: {
        Args: {
          p_crm?: string
          p_display_name: string
          p_insurance_info?: string
          p_phone_whatsapp?: string
          p_primary_color?: string
          p_secondary_color?: string
          p_slug: string
          p_specialty?: string
        }
        Returns: string
      }
      create_public_appointment_request: {
        Args: {
          p_clinic_slug: string
          p_consultation_type?: string
          p_guardian_email?: string
          p_guardian_name?: string
          p_guardian_phone: string
          p_idempotency_key?: string
          p_insurance_name?: string
          p_lgpd_consent?: boolean
          p_lgpd_terms_version?: string
          p_patient_birth_date: string
          p_patient_cpf?: string
          p_patient_name: string
          p_reason?: string
          p_slot_start: string
        }
        Returns: {
          appointment_id: string
          ends_at: string
          protocol: string
          starts_at: string
          status: string
        }[]
      }
      create_public_waitlist_entry: {
        Args: {
          p_clinic_slug: string
          p_guardian_phone: string
          p_insurance_name: string
          p_lgpd_consent?: boolean
          p_lgpd_terms_version?: string
          p_patient_birth_date: string
          p_patient_cpf?: string
          p_patient_name: string
          p_preferred_period?: string
          p_reason?: string
        }
        Returns: {
          created_at: string
          status: string
          waitlist_id: string
        }[]
      }
      get_available_dates: {
        Args: {
          p_clinic_slug: string
          p_end_date: string
          p_insurance_name?: string
          p_start_date: string
        }
        Returns: {
          available_date: string
        }[]
      }
      get_available_slots: {
        Args: {
          p_clinic_slug: string
          p_date: string
          p_insurance_name?: string
        }
        Returns: {
          slot_end: string
          slot_start: string
        }[]
      }
      get_clinic_appointments_page: {
        Args: {
          p_clinic_id: string
          p_cutoff_at?: string
          p_end_at?: string
          p_page?: number
          p_page_size?: number
          p_search?: string
          p_status?: string
        }
        Returns: {
          admin_notes: string
          clinic_id: string
          consultation_type: string
          created_at: string
          ends_at: string
          guardian_full_name: string
          guardian_id: string
          guardian_phone_whatsapp: string
          id: string
          insurance_name: string
          lgpd_consent_at: string
          lgpd_terms_version: string
          patient_birth_date: string
          patient_full_name: string
          patient_id: string
          protocol: string
          reason: string
          source: string
          starts_at: string
          status: string
          total_count: number
        }[]
      }
      get_clinic_patients_page: {
        Args: {
          p_clinic_id: string
          p_page?: number
          p_page_size?: number
          p_search?: string
        }
        Returns: {
          appointments: Json
          birth_date: string
          created_at: string
          full_name: string
          guardian_full_name: string
          guardian_id: string
          guardian_phone_whatsapp: string
          id: string
          total_count: number
        }[]
      }
      get_clinic_reports_page: {
        Args: {
          p_clinic_id: string
          p_end_at: string
          p_page?: number
          p_page_size?: number
          p_start_at: string
        }
        Returns: {
          cancelled_count: number
          completed_count: number
          confirmed_count: number
          ends_at: string
          guardian_phone_whatsapp: string
          id: string
          insurance_name: string
          lgpd_consent_at: string
          lgpd_terms_version: string
          no_show_count: number
          patient_birth_date: string
          patient_full_name: string
          pending_count: number
          protocol: string
          reason: string
          starts_at: string
          status: string
          total_count: number
        }[]
      }
      get_clinic_waitlist_page: {
        Args: {
          p_clinic_id: string
          p_page?: number
          p_page_size?: number
          p_search?: string
          p_status?: string
        }
        Returns: {
          appointment_id: string
          clinic_id: string
          created_at: string
          guardian_phone: string
          id: string
          insurance_name: string
          lgpd_consent_at: string
          lgpd_terms_version: string
          patient_birth_date: string
          patient_name: string
          preferred_period: string
          reason: string
          status: string
          total_count: number
        }[]
      }
      get_matching_waitlist_for_slot: {
        Args: { p_clinic_id: string; p_slot_start: string }
        Returns: {
          created_at: string
          guardian_phone: string
          id: string
          insurance_name: string
          patient_birth_date: string
          patient_name: string
          preferred_period: string
          status: string
        }[]
      }
      get_public_appointment_by_protocol: {
        Args: { p_clinic_slug?: string; p_protocol: string }
        Returns: {
          can_cancel: boolean
          clinic_name: string
          clinic_slug: string
          consultation_type: string
          ends_at: string
          patient_name: string
          protocol: string
          starts_at: string
          status: string
        }[]
      }
      search_public_appointments: {
        Args: { p_clinic_slug?: string; p_query: string }
        Returns: {
          can_cancel: boolean
          clinic_name: string
          clinic_slug: string
          consultation_type: string
          ends_at: string
          patient_name: string
          protocol: string
          starts_at: string
          status: string
        }[]
      }
      get_public_clinic_insurances: {
        Args: { p_slug: string }
        Returns: {
          allowed_days: number[]
          id: string
          name: string
        }[]
      }
      get_public_clinic_profile: {
        Args: { p_slug: string }
        Returns: {
          additional_addresses: Json
          address: string
          closed_agenda_message: string
          crm: string
          display_name: string
          id: string
          insurance_info: string
          logo_url: string
          max_advance_days: number
          min_advance_hours: number
          primary_color: string
          secondary_color: string
          slot_duration_minutes: number
          slug: string
          specialty: string
          success_message: string
          timezone: string
          waitlist_enabled: boolean
          welcome_message: string
        }[]
      }
      has_tenant_access: {
        Args: { p_clinic_id: string; p_roles?: string[] }
        Returns: boolean
      }
      is_clinic_owner: { Args: { p_clinic_id: string }; Returns: boolean }
      is_platform_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_slug_available: {
        Args: { p_exclude_clinic_id?: string; p_slug: string }
        Returns: boolean
      }
      reschedule_appointment: {
        Args: { p_appointment_id: string; p_new_starts_at: string }
        Returns: {
          appointment_id: string
          ends_at: string
          starts_at: string
          status: string
        }[]
      }
      sa_change_tenant_status: {
        Args: { p_clinic_id: string; p_new_status: string; p_reason?: string }
        Returns: undefined
      }
      sa_check_platform_health: {
        Args: Record<PropertyKey, never>
        Returns: {
          active_clinics: number
          checked_at: string
          db_ok: boolean
          recent_audit_events_24h: number
        }[]
      }
      sa_create_tenant: {
        Args: {
          p_account_status?: string
          p_display_name: string
          p_owner_email: string
          p_phone_whatsapp?: string
          p_plan_id?: string
          p_slug: string
          p_specialty?: string
        }
        Returns: string
      }
      sa_get_dashboard_metrics: {
        Args: Record<PropertyKey, never>
        Returns: {
          active_clinics: number
          closed_clinics: number
          month_appointments: number
          new_clinics_30d: number
          onboarding_clinics: number
          suspended_clinics: number
          total_admin_users: number
          total_appointments: number
          total_clinics: number
        }[]
      }
      sa_list_tenants: {
        Args: Record<PropertyKey, never>
        Returns: {
          account_status: string
          appointments_count: number
          created_at: string
          display_name: string
          id: string
          phone_whatsapp: string
          plan_id: string
          plan_name: string
          slug: string
          specialty: string
          status_reason: string
          users_count: number
        }[]
      }
      sa_list_users: {
        Args: Record<PropertyKey, never>
        Returns: {
          clinic_id: string
          clinic_name: string
          email: string
          full_name: string
          is_active: boolean
          membership_id: string
          role: string
          user_created_at: string
          user_id: string
        }[]
      }
      sa_revoke_membership: {
        Args: { p_membership_id: string; p_reason?: string }
        Returns: undefined
      }
      sa_update_tenant: {
        Args: {
          p_clinic_id: string
          p_display_name: string
          p_phone_whatsapp?: string
          p_plan_id?: string
          p_slug: string
        }
        Returns: undefined
      }
      save_clinic_availability: {
        Args: {
          p_clinic_id: string
          p_max_advance_days: number
          p_min_advance_hours: number
          p_rules: Json
          p_slot_duration_minutes: number
        }
        Returns: undefined
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const

