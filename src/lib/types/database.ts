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
    PostgrestVersion: "14.15"
  }
  public: {
    Tables: {
      active_effects: {
        Row: {
          config: Json
          consumed_at: string | null
          created_at: string
          expires_at: string | null
          family_id: string
          id: string
          profile_id: string
          remaining: number | null
          source_purchase_id: string | null
          starts_at: string
          type: Database["public"]["Enums"]["effect_type"]
        }
        Insert: {
          config?: Json
          consumed_at?: string | null
          created_at?: string
          expires_at?: string | null
          family_id: string
          id?: string
          profile_id: string
          remaining?: number | null
          source_purchase_id?: string | null
          starts_at?: string
          type: Database["public"]["Enums"]["effect_type"]
        }
        Update: {
          config?: Json
          consumed_at?: string | null
          created_at?: string
          expires_at?: string | null
          family_id?: string
          id?: string
          profile_id?: string
          remaining?: number | null
          source_purchase_id?: string | null
          starts_at?: string
          type?: Database["public"]["Enums"]["effect_type"]
        }
        Relationships: [
          {
            foreignKeyName: "active_effects_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "active_effects_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "earning_rate"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "active_effects_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profile_balances"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "active_effects_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "active_effects_source_purchase_id_fkey"
            columns: ["source_purchase_id"]
            isOneToOne: false
            referencedRelation: "reward_purchases"
            referencedColumns: ["id"]
          },
        ]
      }
      auction_bids: {
        Row: {
          auction_id: string
          created_at: string
          family_id: string
          id: string
          points: number
          profile_id: string
        }
        Insert: {
          auction_id: string
          created_at?: string
          family_id: string
          id?: string
          points: number
          profile_id: string
        }
        Update: {
          auction_id?: string
          created_at?: string
          family_id?: string
          id?: string
          points?: number
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "auction_bids_auction_id_fkey"
            columns: ["auction_id"]
            isOneToOne: false
            referencedRelation: "auctions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "auction_bids_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "auction_bids_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "earning_rate"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "auction_bids_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profile_balances"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "auction_bids_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      auctions: {
        Row: {
          closed_at: string | null
          closes_at: string
          created_at: string
          created_by: string
          family_id: string
          id: string
          opens_at: string
          reward_id: string
          start_points: number
          status: Database["public"]["Enums"]["auction_status"]
          winner_id: string | null
          winning_bid: number | null
        }
        Insert: {
          closed_at?: string | null
          closes_at: string
          created_at?: string
          created_by: string
          family_id: string
          id?: string
          opens_at?: string
          reward_id: string
          start_points?: number
          status?: Database["public"]["Enums"]["auction_status"]
          winner_id?: string | null
          winning_bid?: number | null
        }
        Update: {
          closed_at?: string | null
          closes_at?: string
          created_at?: string
          created_by?: string
          family_id?: string
          id?: string
          opens_at?: string
          reward_id?: string
          start_points?: number
          status?: Database["public"]["Enums"]["auction_status"]
          winner_id?: string | null
          winning_bid?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "auctions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "earning_rate"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "auctions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profile_balances"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "auctions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "auctions_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "auctions_reward_id_fkey"
            columns: ["reward_id"]
            isOneToOne: false
            referencedRelation: "rewards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "auctions_winner_id_fkey"
            columns: ["winner_id"]
            isOneToOne: false
            referencedRelation: "earning_rate"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "auctions_winner_id_fkey"
            columns: ["winner_id"]
            isOneToOne: false
            referencedRelation: "profile_balances"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "auctions_winner_id_fkey"
            columns: ["winner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          after: Json | null
          before: Json | null
          created_at: string
          family_id: string
          id: number
          target_id: string | null
          target_type: string | null
        }
        Insert: {
          action: string
          actor_id?: string | null
          after?: Json | null
          before?: Json | null
          created_at?: string
          family_id: string
          id?: never
          target_id?: string | null
          target_type?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          after?: Json | null
          before?: Json | null
          created_at?: string
          family_id?: string
          id?: never
          target_id?: string | null
          target_type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "earning_rate"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "audit_log_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profile_balances"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "audit_log_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_log_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      auth_attempts: {
        Row: {
          failed_count: number
          last_failed_at: string | null
          locked_until: string | null
          profile_id: string
          updated_at: string
        }
        Insert: {
          failed_count?: number
          last_failed_at?: string | null
          locked_until?: string | null
          profile_id: string
          updated_at?: string
        }
        Update: {
          failed_count?: number
          last_failed_at?: string | null
          locked_until?: string | null
          profile_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "auth_attempts_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "earning_rate"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "auth_attempts_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profile_balances"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "auth_attempts_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      budget_accounts: {
        Row: {
          created_at: string
          family_id: string
          id: string
          is_active: boolean
          name: string
          opening_balance_cents: number
          owner_profile_id: string | null
          type: Database["public"]["Enums"]["budget_account_type"]
        }
        Insert: {
          created_at?: string
          family_id: string
          id?: string
          is_active?: boolean
          name: string
          opening_balance_cents?: number
          owner_profile_id?: string | null
          type: Database["public"]["Enums"]["budget_account_type"]
        }
        Update: {
          created_at?: string
          family_id?: string
          id?: string
          is_active?: boolean
          name?: string
          opening_balance_cents?: number
          owner_profile_id?: string | null
          type?: Database["public"]["Enums"]["budget_account_type"]
        }
        Relationships: [
          {
            foreignKeyName: "budget_accounts_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "budget_accounts_owner_profile_id_fkey"
            columns: ["owner_profile_id"]
            isOneToOne: false
            referencedRelation: "earning_rate"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "budget_accounts_owner_profile_id_fkey"
            columns: ["owner_profile_id"]
            isOneToOne: false
            referencedRelation: "profile_balances"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "budget_accounts_owner_profile_id_fkey"
            columns: ["owner_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      budget_categories: {
        Row: {
          created_at: string
          family_id: string
          id: string
          kind: Database["public"]["Enums"]["budget_category_kind"]
          name: string
          parent_id: string | null
          sort_order: number
        }
        Insert: {
          created_at?: string
          family_id: string
          id?: string
          kind: Database["public"]["Enums"]["budget_category_kind"]
          name: string
          parent_id?: string | null
          sort_order?: number
        }
        Update: {
          created_at?: string
          family_id?: string
          id?: string
          kind?: Database["public"]["Enums"]["budget_category_kind"]
          name?: string
          parent_id?: string | null
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "budget_categories_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "budget_categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "budget_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      budget_recurrings: {
        Row: {
          account_id: string
          amount_cents: number
          auto_post: boolean
          bymonthday: number[] | null
          category_id: string | null
          created_at: string
          family_id: string
          freq: Database["public"]["Enums"]["recur_freq"]
          id: string
          interval_n: number
          is_active: boolean
          label: string
          next_due_on: string
        }
        Insert: {
          account_id: string
          amount_cents: number
          auto_post?: boolean
          bymonthday?: number[] | null
          category_id?: string | null
          created_at?: string
          family_id: string
          freq: Database["public"]["Enums"]["recur_freq"]
          id?: string
          interval_n?: number
          is_active?: boolean
          label: string
          next_due_on: string
        }
        Update: {
          account_id?: string
          amount_cents?: number
          auto_post?: boolean
          bymonthday?: number[] | null
          category_id?: string | null
          created_at?: string
          family_id?: string
          freq?: Database["public"]["Enums"]["recur_freq"]
          id?: string
          interval_n?: number
          is_active?: boolean
          label?: string
          next_due_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "budget_recurrings_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "budget_account_balances"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "budget_recurrings_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "budget_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "budget_recurrings_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "budget_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "budget_recurrings_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      budget_transactions: {
        Row: {
          account_id: string
          amount_cents: number
          category_id: string | null
          created_at: string
          created_by: string | null
          family_id: string
          id: string
          label: string
          occurred_on: string
          point_transaction_id: string | null
          recurring_id: string | null
        }
        Insert: {
          account_id: string
          amount_cents: number
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          family_id: string
          id?: string
          label: string
          occurred_on: string
          point_transaction_id?: string | null
          recurring_id?: string | null
        }
        Update: {
          account_id?: string
          amount_cents?: number
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          family_id?: string
          id?: string
          label?: string
          occurred_on?: string
          point_transaction_id?: string | null
          recurring_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "budget_transactions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "budget_account_balances"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "budget_transactions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "budget_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "budget_transactions_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "budget_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "budget_transactions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "earning_rate"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "budget_transactions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profile_balances"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "budget_transactions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "budget_transactions_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "budget_transactions_point_transaction_id_fkey"
            columns: ["point_transaction_id"]
            isOneToOne: false
            referencedRelation: "point_transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "budget_transactions_recurring_id_fkey"
            columns: ["recurring_id"]
            isOneToOne: false
            referencedRelation: "budget_recurrings"
            referencedColumns: ["id"]
          },
        ]
      }
      event_participants: {
        Row: {
          event_id: string
          profile_id: string
        }
        Insert: {
          event_id: string
          profile_id: string
        }
        Update: {
          event_id?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_participants_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_participants_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "earning_rate"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "event_participants_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profile_balances"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "event_participants_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          all_day: boolean
          created_at: string
          created_by: string
          description: string | null
          ends_at: string | null
          family_id: string
          id: string
          kind: Database["public"]["Enums"]["event_kind"]
          location: string | null
          reminders_min: number[]
          starts_at: string
          title: string
          updated_at: string
          visibility: Database["public"]["Enums"]["event_visibility"]
        }
        Insert: {
          all_day?: boolean
          created_at?: string
          created_by: string
          description?: string | null
          ends_at?: string | null
          family_id: string
          id?: string
          kind?: Database["public"]["Enums"]["event_kind"]
          location?: string | null
          reminders_min?: number[]
          starts_at: string
          title: string
          updated_at?: string
          visibility?: Database["public"]["Enums"]["event_visibility"]
        }
        Update: {
          all_day?: boolean
          created_at?: string
          created_by?: string
          description?: string | null
          ends_at?: string | null
          family_id?: string
          id?: string
          kind?: Database["public"]["Enums"]["event_kind"]
          location?: string | null
          reminders_min?: number[]
          starts_at?: string
          title?: string
          updated_at?: string
          visibility?: Database["public"]["Enums"]["event_visibility"]
        }
        Relationships: [
          {
            foreignKeyName: "events_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "earning_rate"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "events_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profile_balances"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "events_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      families: {
        Row: {
          consent_given_at: string | null
          consent_given_by: string | null
          created_at: string
          currency: string
          id: string
          join_code: string
          name: string
          timezone: string
          updated_at: string
          week_starts_on: number
        }
        Insert: {
          consent_given_at?: string | null
          consent_given_by?: string | null
          created_at?: string
          currency?: string
          id?: string
          join_code?: string
          name: string
          timezone?: string
          updated_at?: string
          week_starts_on?: number
        }
        Update: {
          consent_given_at?: string | null
          consent_given_by?: string | null
          created_at?: string
          currency?: string
          id?: string
          join_code?: string
          name?: string
          timezone?: string
          updated_at?: string
          week_starts_on?: number
        }
        Relationships: [
          {
            foreignKeyName: "families_consent_given_by_fkey"
            columns: ["consent_given_by"]
            isOneToOne: false
            referencedRelation: "earning_rate"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "families_consent_given_by_fkey"
            columns: ["consent_given_by"]
            isOneToOne: false
            referencedRelation: "profile_balances"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "families_consent_given_by_fkey"
            columns: ["consent_given_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      family_pots: {
        Row: {
          achieved_at: string | null
          created_at: string
          created_by: string | null
          family_id: string
          fulfilled_at: string | null
          fulfilled_by: string | null
          goal_points: number
          id: string
          is_active: boolean
          name: string
          reward_text: string | null
        }
        Insert: {
          achieved_at?: string | null
          created_at?: string
          created_by?: string | null
          family_id: string
          fulfilled_at?: string | null
          fulfilled_by?: string | null
          goal_points: number
          id?: string
          is_active?: boolean
          name: string
          reward_text?: string | null
        }
        Update: {
          achieved_at?: string | null
          created_at?: string
          created_by?: string | null
          family_id?: string
          fulfilled_at?: string | null
          fulfilled_by?: string | null
          goal_points?: number
          id?: string
          is_active?: boolean
          name?: string
          reward_text?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "family_pots_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "earning_rate"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "family_pots_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profile_balances"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "family_pots_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "family_pots_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "family_pots_fulfilled_by_fkey"
            columns: ["fulfilled_by"]
            isOneToOne: false
            referencedRelation: "earning_rate"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "family_pots_fulfilled_by_fkey"
            columns: ["fulfilled_by"]
            isOneToOne: false
            referencedRelation: "profile_balances"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "family_pots_fulfilled_by_fkey"
            columns: ["fulfilled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      family_settings: {
        Row: {
          accent_hex: string
          allow_points_to_currency: boolean
          default_validator_mode: Database["public"]["Enums"]["validator_mode"]
          family_id: string
          monthly_conversion_cap_points: number
          monthly_point_budget: number
          photo_retention_days: number
          points_per_currency_unit: number
          substitution_bonus_pct: number
          updated_at: string
        }
        Insert: {
          accent_hex?: string
          allow_points_to_currency?: boolean
          default_validator_mode?: Database["public"]["Enums"]["validator_mode"]
          family_id: string
          monthly_conversion_cap_points?: number
          monthly_point_budget?: number
          photo_retention_days?: number
          points_per_currency_unit?: number
          substitution_bonus_pct?: number
          updated_at?: string
        }
        Update: {
          accent_hex?: string
          allow_points_to_currency?: boolean
          default_validator_mode?: Database["public"]["Enums"]["validator_mode"]
          family_id?: string
          monthly_conversion_cap_points?: number
          monthly_point_budget?: number
          photo_retention_days?: number
          points_per_currency_unit?: number
          substitution_bonus_pct?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "family_settings_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: true
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      habit_streaks: {
        Row: {
          best_len: number
          current_len: number
          last_date: string | null
          profile_id: string
          task_id: string
          updated_at: string
        }
        Insert: {
          best_len?: number
          current_len?: number
          last_date?: string | null
          profile_id: string
          task_id: string
          updated_at?: string
        }
        Update: {
          best_len?: number
          current_len?: number
          last_date?: string | null
          profile_id?: string
          task_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "habit_streaks_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "earning_rate"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "habit_streaks_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profile_balances"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "habit_streaks_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "habit_streaks_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      member_absences: {
        Row: {
          created_at: string
          created_by: string | null
          ends_on: string
          family_id: string
          id: string
          profile_id: string
          reason: string | null
          starts_on: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          ends_on: string
          family_id: string
          id?: string
          profile_id: string
          reason?: string | null
          starts_on: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          ends_on?: string
          family_id?: string
          id?: string
          profile_id?: string
          reason?: string | null
          starts_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_absences_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "earning_rate"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "member_absences_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profile_balances"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "member_absences_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_absences_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_absences_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "earning_rate"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "member_absences_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profile_balances"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "member_absences_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          family_id: string
          href: string | null
          id: string
          payload: Json
          profile_id: string
          pushed_at: string | null
          read_at: string | null
          title: string
          type: string
        }
        Insert: {
          body?: string | null
          created_at?: string
          family_id: string
          href?: string | null
          id?: string
          payload?: Json
          profile_id: string
          pushed_at?: string | null
          read_at?: string | null
          title: string
          type: string
        }
        Update: {
          body?: string | null
          created_at?: string
          family_id?: string
          href?: string | null
          id?: string
          payload?: Json
          profile_id?: string
          pushed_at?: string | null
          read_at?: string | null
          title?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "earning_rate"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "notifications_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profile_balances"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "notifications_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      point_transactions: {
        Row: {
          created_at: string
          created_by: string | null
          delta: number
          family_id: string
          id: string
          note: string | null
          pot_id: string | null
          profile_id: string | null
          reason: Database["public"]["Enums"]["point_reason"]
          ref_id: string | null
          ref_type: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          delta: number
          family_id: string
          id?: string
          note?: string | null
          pot_id?: string | null
          profile_id?: string | null
          reason: Database["public"]["Enums"]["point_reason"]
          ref_id?: string | null
          ref_type?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          delta?: number
          family_id?: string
          id?: string
          note?: string | null
          pot_id?: string | null
          profile_id?: string | null
          reason?: Database["public"]["Enums"]["point_reason"]
          ref_id?: string | null
          ref_type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "point_transactions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "earning_rate"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "point_transactions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profile_balances"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "point_transactions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "point_transactions_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "point_transactions_pot_id_fkey"
            columns: ["pot_id"]
            isOneToOne: false
            referencedRelation: "family_pots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "point_transactions_pot_id_fkey"
            columns: ["pot_id"]
            isOneToOne: false
            referencedRelation: "pot_progress"
            referencedColumns: ["pot_id"]
          },
          {
            foreignKeyName: "point_transactions_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "earning_rate"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "point_transactions_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profile_balances"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "point_transactions_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          birth_date: string | null
          color_index: number
          created_at: string
          deactivated_at: string | null
          family_id: string
          first_name: string
          id: string
          is_active: boolean
          is_owner: boolean
          role: Database["public"]["Enums"]["member_role"]
          sort_order: number
          updated_at: string
        }
        Insert: {
          birth_date?: string | null
          color_index?: number
          created_at?: string
          deactivated_at?: string | null
          family_id: string
          first_name: string
          id: string
          is_active?: boolean
          is_owner?: boolean
          role: Database["public"]["Enums"]["member_role"]
          sort_order?: number
          updated_at?: string
        }
        Update: {
          birth_date?: string | null
          color_index?: number
          created_at?: string
          deactivated_at?: string | null
          family_id?: string
          first_name?: string
          id?: string
          is_active?: boolean
          is_owner?: boolean
          role?: Database["public"]["Enums"]["member_role"]
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          last_seen_at: string
          p256dh: string
          profile_id: string
          user_agent: string | null
        }
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          last_seen_at?: string
          p256dh: string
          profile_id: string
          user_agent?: string | null
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          last_seen_at?: string
          p256dh?: string
          profile_id?: string
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "earning_rate"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "push_subscriptions_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profile_balances"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "push_subscriptions_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reward_purchases: {
        Row: {
          cost_points: number
          decided_at: string | null
          decided_by: string | null
          decline_reason: string | null
          family_id: string
          fulfilled_at: string | null
          id: string
          profile_id: string
          requested_at: string
          reward_id: string
          status: Database["public"]["Enums"]["purchase_status"]
        }
        Insert: {
          cost_points: number
          decided_at?: string | null
          decided_by?: string | null
          decline_reason?: string | null
          family_id: string
          fulfilled_at?: string | null
          id?: string
          profile_id: string
          requested_at?: string
          reward_id: string
          status?: Database["public"]["Enums"]["purchase_status"]
        }
        Update: {
          cost_points?: number
          decided_at?: string | null
          decided_by?: string | null
          decline_reason?: string | null
          family_id?: string
          fulfilled_at?: string | null
          id?: string
          profile_id?: string
          requested_at?: string
          reward_id?: string
          status?: Database["public"]["Enums"]["purchase_status"]
        }
        Relationships: [
          {
            foreignKeyName: "reward_purchases_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "earning_rate"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "reward_purchases_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "profile_balances"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "reward_purchases_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reward_purchases_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reward_purchases_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "earning_rate"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "reward_purchases_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profile_balances"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "reward_purchases_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reward_purchases_reward_id_fkey"
            columns: ["reward_id"]
            isOneToOne: false
            referencedRelation: "rewards"
            referencedColumns: ["id"]
          },
        ]
      }
      rewards: {
        Row: {
          cooldown_days: number | null
          cost_points: number
          created_at: string
          created_by: string
          description: string | null
          effect: Database["public"]["Enums"]["effect_type"] | null
          effect_config: Json
          family_id: string
          id: string
          image_path: string | null
          is_active: boolean
          min_age: number | null
          per_member_limit: number | null
          requires_approval: boolean
          sort_order: number
          stock: number | null
          title: string
          type: Database["public"]["Enums"]["reward_type"]
          updated_at: string
        }
        Insert: {
          cooldown_days?: number | null
          cost_points: number
          created_at?: string
          created_by: string
          description?: string | null
          effect?: Database["public"]["Enums"]["effect_type"] | null
          effect_config?: Json
          family_id: string
          id?: string
          image_path?: string | null
          is_active?: boolean
          min_age?: number | null
          per_member_limit?: number | null
          requires_approval?: boolean
          sort_order?: number
          stock?: number | null
          title: string
          type: Database["public"]["Enums"]["reward_type"]
          updated_at?: string
        }
        Update: {
          cooldown_days?: number | null
          cost_points?: number
          created_at?: string
          created_by?: string
          description?: string | null
          effect?: Database["public"]["Enums"]["effect_type"] | null
          effect_config?: Json
          family_id?: string
          id?: string
          image_path?: string | null
          is_active?: boolean
          min_age?: number | null
          per_member_limit?: number | null
          requires_approval?: boolean
          sort_order?: number
          stock?: number | null
          title?: string
          type?: Database["public"]["Enums"]["reward_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rewards_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "earning_rate"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "rewards_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profile_balances"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "rewards_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rewards_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      rotation_ledger: {
        Row: {
          created_at: string
          debt_delta: number
          family_id: string
          from_profile: string
          id: string
          occurrence_id: string | null
          reason: Database["public"]["Enums"]["substitution_reason"]
          settled_at: string | null
          settled_by_occurrence: string | null
          task_id: string
          to_profile: string
        }
        Insert: {
          created_at?: string
          debt_delta?: number
          family_id: string
          from_profile: string
          id?: string
          occurrence_id?: string | null
          reason: Database["public"]["Enums"]["substitution_reason"]
          settled_at?: string | null
          settled_by_occurrence?: string | null
          task_id: string
          to_profile: string
        }
        Update: {
          created_at?: string
          debt_delta?: number
          family_id?: string
          from_profile?: string
          id?: string
          occurrence_id?: string | null
          reason?: Database["public"]["Enums"]["substitution_reason"]
          settled_at?: string | null
          settled_by_occurrence?: string | null
          task_id?: string
          to_profile?: string
        }
        Relationships: [
          {
            foreignKeyName: "rotation_ledger_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rotation_ledger_from_profile_fkey"
            columns: ["from_profile"]
            isOneToOne: false
            referencedRelation: "earning_rate"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "rotation_ledger_from_profile_fkey"
            columns: ["from_profile"]
            isOneToOne: false
            referencedRelation: "profile_balances"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "rotation_ledger_from_profile_fkey"
            columns: ["from_profile"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rotation_ledger_occurrence_id_fkey"
            columns: ["occurrence_id"]
            isOneToOne: false
            referencedRelation: "task_occurrences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rotation_ledger_settled_by_occurrence_fkey"
            columns: ["settled_by_occurrence"]
            isOneToOne: false
            referencedRelation: "task_occurrences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rotation_ledger_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rotation_ledger_to_profile_fkey"
            columns: ["to_profile"]
            isOneToOne: false
            referencedRelation: "earning_rate"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "rotation_ledger_to_profile_fkey"
            columns: ["to_profile"]
            isOneToOne: false
            referencedRelation: "profile_balances"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "rotation_ledger_to_profile_fkey"
            columns: ["to_profile"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      rotation_state: {
        Row: {
          cursor_pos: number
          task_id: string
          updated_at: string
        }
        Insert: {
          cursor_pos?: number
          task_id: string
          updated_at?: string
        }
        Update: {
          cursor_pos?: number
          task_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rotation_state_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: true
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      storage_purge_queue: {
        Row: {
          attempts: number
          bucket: string
          deleted_at: string | null
          id: number
          last_error: string | null
          path: string
          requested_at: string
        }
        Insert: {
          attempts?: number
          bucket: string
          deleted_at?: string | null
          id?: never
          last_error?: string | null
          path: string
          requested_at?: string
        }
        Update: {
          attempts?: number
          bucket?: string
          deleted_at?: string | null
          id?: never
          last_error?: string | null
          path?: string
          requested_at?: string
        }
        Relationships: []
      }
      swap_requests: {
        Row: {
          created_at: string
          expires_at: string
          family_id: string
          from_profile: string
          id: string
          message: string | null
          occurrence_id: string
          offer_points: number
          responded_at: string | null
          status: Database["public"]["Enums"]["swap_status"]
          to_profile: string
        }
        Insert: {
          created_at?: string
          expires_at?: string
          family_id: string
          from_profile: string
          id?: string
          message?: string | null
          occurrence_id: string
          offer_points?: number
          responded_at?: string | null
          status?: Database["public"]["Enums"]["swap_status"]
          to_profile: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          family_id?: string
          from_profile?: string
          id?: string
          message?: string | null
          occurrence_id?: string
          offer_points?: number
          responded_at?: string | null
          status?: Database["public"]["Enums"]["swap_status"]
          to_profile?: string
        }
        Relationships: [
          {
            foreignKeyName: "swap_requests_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "swap_requests_from_profile_fkey"
            columns: ["from_profile"]
            isOneToOne: false
            referencedRelation: "earning_rate"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "swap_requests_from_profile_fkey"
            columns: ["from_profile"]
            isOneToOne: false
            referencedRelation: "profile_balances"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "swap_requests_from_profile_fkey"
            columns: ["from_profile"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "swap_requests_occurrence_id_fkey"
            columns: ["occurrence_id"]
            isOneToOne: false
            referencedRelation: "task_occurrences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "swap_requests_to_profile_fkey"
            columns: ["to_profile"]
            isOneToOne: false
            referencedRelation: "earning_rate"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "swap_requests_to_profile_fkey"
            columns: ["to_profile"]
            isOneToOne: false
            referencedRelation: "profile_balances"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "swap_requests_to_profile_fkey"
            columns: ["to_profile"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      task_assignees: {
        Row: {
          is_active: boolean
          position: number
          profile_id: string
          task_id: string
        }
        Insert: {
          is_active?: boolean
          position: number
          profile_id: string
          task_id: string
        }
        Update: {
          is_active?: boolean
          position?: number
          profile_id?: string
          task_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_assignees_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "earning_rate"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "task_assignees_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profile_balances"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "task_assignees_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_assignees_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      task_categories: {
        Row: {
          created_at: string
          family_id: string
          id: string
          name: string
          sort_order: number
        }
        Insert: {
          created_at?: string
          family_id: string
          id?: string
          name: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          family_id?: string
          id?: string
          name?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "task_categories_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      task_occurrences: {
        Row: {
          assignee_id: string | null
          claimed_by: string | null
          completed_at: string | null
          completed_by: string | null
          created_at: string
          deferred_at: string | null
          due_at: string | null
          family_id: string
          group_key: string | null
          id: string
          original_assignee_id: string | null
          photo_expires_on: string | null
          photo_path: string | null
          points_awarded: number | null
          quality: Database["public"]["Enums"]["occurrence_quality"] | null
          rejection_reason: string | null
          scheduled_for: string
          status: Database["public"]["Enums"]["occurrence_status"]
          task_id: string
          validated_at: string | null
          validated_by: string | null
        }
        Insert: {
          assignee_id?: string | null
          claimed_by?: string | null
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          deferred_at?: string | null
          due_at?: string | null
          family_id: string
          group_key?: string | null
          id?: string
          original_assignee_id?: string | null
          photo_expires_on?: string | null
          photo_path?: string | null
          points_awarded?: number | null
          quality?: Database["public"]["Enums"]["occurrence_quality"] | null
          rejection_reason?: string | null
          scheduled_for: string
          status?: Database["public"]["Enums"]["occurrence_status"]
          task_id: string
          validated_at?: string | null
          validated_by?: string | null
        }
        Update: {
          assignee_id?: string | null
          claimed_by?: string | null
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          deferred_at?: string | null
          due_at?: string | null
          family_id?: string
          group_key?: string | null
          id?: string
          original_assignee_id?: string | null
          photo_expires_on?: string | null
          photo_path?: string | null
          points_awarded?: number | null
          quality?: Database["public"]["Enums"]["occurrence_quality"] | null
          rejection_reason?: string | null
          scheduled_for?: string
          status?: Database["public"]["Enums"]["occurrence_status"]
          task_id?: string
          validated_at?: string | null
          validated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "task_occurrences_assignee_id_fkey"
            columns: ["assignee_id"]
            isOneToOne: false
            referencedRelation: "earning_rate"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "task_occurrences_assignee_id_fkey"
            columns: ["assignee_id"]
            isOneToOne: false
            referencedRelation: "profile_balances"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "task_occurrences_assignee_id_fkey"
            columns: ["assignee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_occurrences_claimed_by_fkey"
            columns: ["claimed_by"]
            isOneToOne: false
            referencedRelation: "earning_rate"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "task_occurrences_claimed_by_fkey"
            columns: ["claimed_by"]
            isOneToOne: false
            referencedRelation: "profile_balances"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "task_occurrences_claimed_by_fkey"
            columns: ["claimed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_occurrences_completed_by_fkey"
            columns: ["completed_by"]
            isOneToOne: false
            referencedRelation: "earning_rate"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "task_occurrences_completed_by_fkey"
            columns: ["completed_by"]
            isOneToOne: false
            referencedRelation: "profile_balances"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "task_occurrences_completed_by_fkey"
            columns: ["completed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_occurrences_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_occurrences_original_assignee_id_fkey"
            columns: ["original_assignee_id"]
            isOneToOne: false
            referencedRelation: "earning_rate"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "task_occurrences_original_assignee_id_fkey"
            columns: ["original_assignee_id"]
            isOneToOne: false
            referencedRelation: "profile_balances"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "task_occurrences_original_assignee_id_fkey"
            columns: ["original_assignee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_occurrences_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_occurrences_validated_by_fkey"
            columns: ["validated_by"]
            isOneToOne: false
            referencedRelation: "earning_rate"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "task_occurrences_validated_by_fkey"
            columns: ["validated_by"]
            isOneToOne: false
            referencedRelation: "profile_balances"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "task_occurrences_validated_by_fkey"
            columns: ["validated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      tasks: {
        Row: {
          archived_at: string | null
          assignment_mode: Database["public"]["Enums"]["assignment_mode"]
          bymonthday: number[] | null
          byweekday: number[] | null
          category_id: string | null
          created_at: string
          created_by: string
          description: string | null
          dtstart: string
          due_time: string | null
          family_id: string
          freq: Database["public"]["Enums"]["recur_freq"] | null
          grace_hours: number
          id: string
          interval_n: number
          is_active: boolean
          points: number
          requires_photo: boolean
          requires_validation: boolean
          title: string
          type: Database["public"]["Enums"]["task_type"]
          until: string | null
          updated_at: string
          validator_mode: Database["public"]["Enums"]["validator_mode"]
        }
        Insert: {
          archived_at?: string | null
          assignment_mode: Database["public"]["Enums"]["assignment_mode"]
          bymonthday?: number[] | null
          byweekday?: number[] | null
          category_id?: string | null
          created_at?: string
          created_by: string
          description?: string | null
          dtstart?: string
          due_time?: string | null
          family_id: string
          freq?: Database["public"]["Enums"]["recur_freq"] | null
          grace_hours?: number
          id?: string
          interval_n?: number
          is_active?: boolean
          points?: number
          requires_photo?: boolean
          requires_validation?: boolean
          title: string
          type: Database["public"]["Enums"]["task_type"]
          until?: string | null
          updated_at?: string
          validator_mode?: Database["public"]["Enums"]["validator_mode"]
        }
        Update: {
          archived_at?: string | null
          assignment_mode?: Database["public"]["Enums"]["assignment_mode"]
          bymonthday?: number[] | null
          byweekday?: number[] | null
          category_id?: string | null
          created_at?: string
          created_by?: string
          description?: string | null
          dtstart?: string
          due_time?: string | null
          family_id?: string
          freq?: Database["public"]["Enums"]["recur_freq"] | null
          grace_hours?: number
          id?: string
          interval_n?: number
          is_active?: boolean
          points?: number
          requires_photo?: boolean
          requires_validation?: boolean
          title?: string
          type?: Database["public"]["Enums"]["task_type"]
          until?: string | null
          updated_at?: string
          validator_mode?: Database["public"]["Enums"]["validator_mode"]
        }
        Relationships: [
          {
            foreignKeyName: "tasks_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "task_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "earning_rate"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "tasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profile_balances"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "tasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      budget_account_balances: {
        Row: {
          account_id: string | null
          balance_cents: number | null
          balance_cents_reel: number | null
          ecritures: number | null
          family_id: string | null
          is_active: boolean | null
          name: string | null
          owner_profile_id: string | null
          type: Database["public"]["Enums"]["budget_account_type"] | null
        }
        Relationships: [
          {
            foreignKeyName: "budget_accounts_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "budget_accounts_owner_profile_id_fkey"
            columns: ["owner_profile_id"]
            isOneToOne: false
            referencedRelation: "earning_rate"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "budget_accounts_owner_profile_id_fkey"
            columns: ["owner_profile_id"]
            isOneToOne: false
            referencedRelation: "profile_balances"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "budget_accounts_owner_profile_id_fkey"
            columns: ["owner_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      earning_rate: {
        Row: {
          family_id: string | null
          points_28d: number | null
          points_per_day: number | null
          profile_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      pot_progress: {
        Row: {
          achieved_at: string | null
          current_points: number | null
          family_id: string | null
          goal_points: number | null
          name: string | null
          percent: number | null
          pot_id: string | null
          reward_text: string | null
        }
        Relationships: [
          {
            foreignKeyName: "family_pots_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_balances: {
        Row: {
          balance: number | null
          earned_this_month: number | null
          family_id: string | null
          profile_id: string | null
          spent_this_month: number | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
        ]
      }
      rotation_debts: {
        Row: {
          creditor: string | null
          debtor: string | null
          family_id: string | null
          task_id: string | null
          tours_dus: number | null
        }
        Relationships: [
          {
            foreignKeyName: "rotation_ledger_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rotation_ledger_from_profile_fkey"
            columns: ["debtor"]
            isOneToOne: false
            referencedRelation: "earning_rate"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "rotation_ledger_from_profile_fkey"
            columns: ["debtor"]
            isOneToOne: false
            referencedRelation: "profile_balances"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "rotation_ledger_from_profile_fkey"
            columns: ["debtor"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rotation_ledger_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rotation_ledger_to_profile_fkey"
            columns: ["creditor"]
            isOneToOne: false
            referencedRelation: "earning_rate"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "rotation_ledger_to_profile_fkey"
            columns: ["creditor"]
            isOneToOne: false
            referencedRelation: "profile_balances"
            referencedColumns: ["profile_id"]
          },
          {
            foreignKeyName: "rotation_ledger_to_profile_fkey"
            columns: ["creditor"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      ack_storage_purge: { Args: { p_ids: number[] }; Returns: number }
      add_member: {
        Args: {
          p_birth_date?: string
          p_color_index?: number
          p_first_name: string
          p_profile_id: string
          p_role?: Database["public"]["Enums"]["member_role"]
        }
        Returns: {
          birth_date: string | null
          color_index: number
          created_at: string
          deactivated_at: string | null
          family_id: string
          first_name: string
          id: string
          is_active: boolean
          is_owner: boolean
          role: Database["public"]["Enums"]["member_role"]
          sort_order: number
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      adjust_points: {
        Args: { p_delta: number; p_note: string; p_profile_id: string }
        Returns: number
      }
      cancel_pot: {
        Args: { p_pot_id: string }
        Returns: {
          achieved_at: string | null
          created_at: string
          created_by: string | null
          family_id: string
          fulfilled_at: string | null
          fulfilled_by: string | null
          goal_points: number
          id: string
          is_active: boolean
          name: string
          reward_text: string | null
        }
        SetofOptions: {
          from: "*"
          to: "family_pots"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      claim_occurrence: {
        Args: { p_occurrence_id: string }
        Returns: {
          assignee_id: string | null
          claimed_by: string | null
          completed_at: string | null
          completed_by: string | null
          created_at: string
          deferred_at: string | null
          due_at: string | null
          family_id: string
          group_key: string | null
          id: string
          original_assignee_id: string | null
          photo_expires_on: string | null
          photo_path: string | null
          points_awarded: number | null
          quality: Database["public"]["Enums"]["occurrence_quality"] | null
          rejection_reason: string | null
          scheduled_for: string
          status: Database["public"]["Enums"]["occurrence_status"]
          task_id: string
          validated_at: string | null
          validated_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "task_occurrences"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      claim_storage_purge: {
        Args: { p_limit?: number }
        Returns: {
          bucket: string
          id: number
          path: string
        }[]
      }
      close_auction: {
        Args: { p_auction_id: string }
        Returns: {
          closed_at: string | null
          closes_at: string
          created_at: string
          created_by: string
          family_id: string
          id: string
          opens_at: string
          reward_id: string
          start_points: number
          status: Database["public"]["Enums"]["auction_status"]
          winner_id: string | null
          winning_bid: number | null
        }
        SetofOptions: {
          from: "*"
          to: "auctions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      complete_occurrence: {
        Args: { p_occurrence_id: string; p_photo_path?: string }
        Returns: {
          assignee_id: string | null
          claimed_by: string | null
          completed_at: string | null
          completed_by: string | null
          created_at: string
          deferred_at: string | null
          due_at: string | null
          family_id: string
          group_key: string | null
          id: string
          original_assignee_id: string | null
          photo_expires_on: string | null
          photo_path: string | null
          points_awarded: number | null
          quality: Database["public"]["Enums"]["occurrence_quality"] | null
          rejection_reason: string | null
          scheduled_for: string
          status: Database["public"]["Enums"]["occurrence_status"]
          task_id: string
          validated_at: string | null
          validated_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "task_occurrences"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      contribute_to_pot: {
        Args: { p_points: number; p_pot_id: string }
        Returns: {
          achieved_at: string | null
          created_at: string
          created_by: string | null
          family_id: string
          fulfilled_at: string | null
          fulfilled_by: string | null
          goal_points: number
          id: string
          is_active: boolean
          name: string
          reward_text: string | null
        }
        SetofOptions: {
          from: "*"
          to: "family_pots"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      convert_points_to_currency: {
        Args: { p_points: number; p_profile_id: string }
        Returns: {
          account_id: string
          amount_cents: number
          category_id: string | null
          created_at: string
          created_by: string | null
          family_id: string
          id: string
          label: string
          occurred_on: string
          point_transaction_id: string | null
          recurring_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "budget_transactions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_family: {
        Args: {
          p_family_name: string
          p_first_name: string
          p_timezone?: string
        }
        Returns: {
          consent_given_at: string | null
          consent_given_by: string | null
          created_at: string
          currency: string
          id: string
          join_code: string
          name: string
          timezone: string
          updated_at: string
          week_starts_on: number
        }
        SetofOptions: {
          from: "*"
          to: "families"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_swap: {
        Args: {
          p_message?: string
          p_occurrence_id: string
          p_offer_points?: number
          p_to_profile: string
        }
        Returns: {
          created_at: string
          expires_at: string
          family_id: string
          from_profile: string
          id: string
          message: string | null
          occurrence_id: string
          offer_points: number
          responded_at: string | null
          status: Database["public"]["Enums"]["swap_status"]
          to_profile: string
        }
        SetofOptions: {
          from: "*"
          to: "swap_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      custom_access_token_hook: { Args: { event: Json }; Returns: Json }
      decide_purchase: {
        Args: { p_approve: boolean; p_purchase_id: string; p_reason?: string }
        Returns: {
          cost_points: number
          decided_at: string | null
          decided_by: string | null
          decline_reason: string | null
          family_id: string
          fulfilled_at: string | null
          id: string
          profile_id: string
          requested_at: string
          reward_id: string
          status: Database["public"]["Enums"]["purchase_status"]
        }
        SetofOptions: {
          from: "*"
          to: "reward_purchases"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      defer_occurrence: {
        Args: { p_occurrence_id: string }
        Returns: {
          assignee_id: string | null
          claimed_by: string | null
          completed_at: string | null
          completed_by: string | null
          created_at: string
          deferred_at: string | null
          due_at: string | null
          family_id: string
          group_key: string | null
          id: string
          original_assignee_id: string | null
          photo_expires_on: string | null
          photo_path: string | null
          points_awarded: number | null
          quality: Database["public"]["Enums"]["occurrence_quality"] | null
          rejection_reason: string | null
          scheduled_for: string
          status: Database["public"]["Enums"]["occurrence_status"]
          task_id: string
          validated_at: string | null
          validated_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "task_occurrences"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      delete_budget_transaction: { Args: { p_id: string }; Returns: undefined }
      delete_family: { Args: { p_confirmation: string }; Returns: string[] }
      export_family: { Args: never; Returns: Json }
      fail_storage_purge: {
        Args: { p_error: string; p_ids: number[] }
        Returns: number
      }
      family_members_for_code: {
        Args: { p_code: string }
        Returns: {
          color_index: number
          family_name: string
          first_name: string
          profile_id: string
          role: Database["public"]["Enums"]["member_role"]
        }[]
      }
      fulfil_pot: {
        Args: { p_pot_id: string }
        Returns: {
          achieved_at: string | null
          created_at: string
          created_by: string | null
          family_id: string
          fulfilled_at: string | null
          fulfilled_by: string | null
          goal_points: number
          id: string
          is_active: boolean
          name: string
          reward_text: string | null
        }
        SetofOptions: {
          from: "*"
          to: "family_pots"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      generate_task_occurrences: {
        Args: { p_horizon_days?: number; p_task_id: string }
        Returns: number
      }
      open_child_envelope: {
        Args: { p_profile_id: string }
        Returns: {
          created_at: string
          family_id: string
          id: string
          is_active: boolean
          name: string
          opening_balance_cents: number
          owner_profile_id: string | null
          type: Database["public"]["Enums"]["budget_account_type"]
        }
        SetofOptions: {
          from: "*"
          to: "budget_accounts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      pin_failed: { Args: { p_profile: string }; Returns: number }
      pin_gate: { Args: { p_profile: string }; Returns: number }
      pin_succeeded: { Args: { p_profile: string }; Returns: undefined }
      place_bid: {
        Args: { p_auction_id: string; p_points: number }
        Returns: {
          auction_id: string
          created_at: string
          family_id: string
          id: string
          points: number
          profile_id: string
        }
        SetofOptions: {
          from: "*"
          to: "auction_bids"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      purchase_reward: {
        Args: { p_reward_id: string }
        Returns: {
          cost_points: number
          decided_at: string | null
          decided_by: string | null
          decline_reason: string | null
          family_id: string
          fulfilled_at: string | null
          id: string
          profile_id: string
          requested_at: string
          reward_id: string
          status: Database["public"]["Enums"]["purchase_status"]
        }
        SetofOptions: {
          from: "*"
          to: "reward_purchases"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      record_budget_transaction: {
        Args: {
          p_account_id: string
          p_amount_cents: number
          p_category_id?: string
          p_label: string
          p_occurred_on: string
        }
        Returns: {
          account_id: string
          amount_cents: number
          category_id: string | null
          created_at: string
          created_by: string | null
          family_id: string
          id: string
          label: string
          occurred_on: string
          point_transaction_id: string | null
          recurring_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "budget_transactions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      reject_occurrence: {
        Args: { p_occurrence_id: string; p_reason?: string }
        Returns: {
          assignee_id: string | null
          claimed_by: string | null
          completed_at: string | null
          completed_by: string | null
          created_at: string
          deferred_at: string | null
          due_at: string | null
          family_id: string
          group_key: string | null
          id: string
          original_assignee_id: string | null
          photo_expires_on: string | null
          photo_path: string | null
          points_awarded: number | null
          quality: Database["public"]["Enums"]["occurrence_quality"] | null
          rejection_reason: string | null
          scheduled_for: string
          status: Database["public"]["Enums"]["occurrence_status"]
          task_id: string
          validated_at: string | null
          validated_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "task_occurrences"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      respond_swap: {
        Args: { p_accept: boolean; p_swap_id: string }
        Returns: {
          created_at: string
          expires_at: string
          family_id: string
          from_profile: string
          id: string
          message: string | null
          occurrence_id: string
          offer_points: number
          responded_at: string | null
          status: Database["public"]["Enums"]["swap_status"]
          to_profile: string
        }
        SetofOptions: {
          from: "*"
          to: "swap_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_task_rotation: {
        Args: { p_profiles: string[]; p_task_id: string }
        Returns: undefined
      }
      transfer_between_accounts: {
        Args: {
          p_amount_cents: number
          p_from_account: string
          p_label?: string
          p_occurred_on?: string
          p_to_account: string
        }
        Returns: undefined
      }
      validate_occurrence: {
        Args: {
          p_occurrence_id: string
          p_points_override?: number
          p_quality?: Database["public"]["Enums"]["occurrence_quality"]
        }
        Returns: {
          assignee_id: string | null
          claimed_by: string | null
          completed_at: string | null
          completed_by: string | null
          created_at: string
          deferred_at: string | null
          due_at: string | null
          family_id: string
          group_key: string | null
          id: string
          original_assignee_id: string | null
          photo_expires_on: string | null
          photo_path: string | null
          points_awarded: number | null
          quality: Database["public"]["Enums"]["occurrence_quality"] | null
          rejection_reason: string | null
          scheduled_for: string
          status: Database["public"]["Enums"]["occurrence_status"]
          task_id: string
          validated_at: string | null
          validated_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "task_occurrences"
          isOneToOne: true
          isSetofReturn: false
        }
      }
    }
    Enums: {
      assignment_mode: "fixed" | "rotation" | "open" | "all_members"
      auction_status: "open" | "closed" | "cancelled"
      budget_account_type: "checking" | "savings" | "cash" | "child_envelope"
      budget_category_kind:
        | "income"
        | "fixed_expense"
        | "variable_expense"
        | "saving"
      effect_type:
        | "chore_pass"
        | "double_points"
        | "streak_shield"
        | "defer"
        | "swap_token"
        | "inspection_immunity"
        | "first_pick"
      event_kind: "medical" | "school" | "sport" | "family" | "other"
      event_visibility: "family" | "participants_only"
      member_role: "parent" | "child"
      occurrence_quality: "good" | "partial" | "redo"
      occurrence_status:
        | "pending"
        | "claimed"
        | "done"
        | "validated"
        | "rejected"
        | "skipped"
        | "expired"
      point_reason:
        | "task_validated"
        | "quality_bonus"
        | "early_bonus"
        | "substitution_bonus"
        | "penalty"
        | "purchase"
        | "purchase_refund"
        | "transfer_in"
        | "transfer_out"
        | "currency_conversion"
        | "pot_contribution"
        | "manual_adjustment"
        | "auction"
        | "pot_refund"
      purchase_status:
        | "pending"
        | "approved"
        | "rejected"
        | "fulfilled"
        | "cancelled"
      recur_freq: "daily" | "weekly" | "monthly"
      reward_type: "privilege" | "material" | "in_app_effect" | "currency"
      substitution_reason:
        | "chore_pass"
        | "swap"
        | "absence"
        | "manual"
        | "debt_settlement"
      swap_status: "pending" | "accepted" | "declined" | "expired"
      task_type: "one_off" | "recurring" | "rotating" | "collective" | "habit"
      validator_mode: "any_parent" | "creator_only" | "auto"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      assignment_mode: ["fixed", "rotation", "open", "all_members"],
      auction_status: ["open", "closed", "cancelled"],
      budget_account_type: ["checking", "savings", "cash", "child_envelope"],
      budget_category_kind: [
        "income",
        "fixed_expense",
        "variable_expense",
        "saving",
      ],
      effect_type: [
        "chore_pass",
        "double_points",
        "streak_shield",
        "defer",
        "swap_token",
        "inspection_immunity",
        "first_pick",
      ],
      event_kind: ["medical", "school", "sport", "family", "other"],
      event_visibility: ["family", "participants_only"],
      member_role: ["parent", "child"],
      occurrence_quality: ["good", "partial", "redo"],
      occurrence_status: [
        "pending",
        "claimed",
        "done",
        "validated",
        "rejected",
        "skipped",
        "expired",
      ],
      point_reason: [
        "task_validated",
        "quality_bonus",
        "early_bonus",
        "substitution_bonus",
        "penalty",
        "purchase",
        "purchase_refund",
        "transfer_in",
        "transfer_out",
        "currency_conversion",
        "pot_contribution",
        "manual_adjustment",
        "auction",
        "pot_refund",
      ],
      purchase_status: [
        "pending",
        "approved",
        "rejected",
        "fulfilled",
        "cancelled",
      ],
      recur_freq: ["daily", "weekly", "monthly"],
      reward_type: ["privilege", "material", "in_app_effect", "currency"],
      substitution_reason: [
        "chore_pass",
        "swap",
        "absence",
        "manual",
        "debt_settlement",
      ],
      swap_status: ["pending", "accepted", "declined", "expired"],
      task_type: ["one_off", "recurring", "rotating", "collective", "habit"],
      validator_mode: ["any_parent", "creator_only", "auto"],
    },
  },
} as const
