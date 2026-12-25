/**
 * Generated from supabase/migrations by "npm run db:types". Don't edit by hand.
 */
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

// A type, not an interface: supabase-js needs it to match its own records.
export type Database = {
  public: {
    Tables: {
      assignments: {
        Row: {
          assignee_id: string | null;
          created_at: string;
          created_by: string | null;
          done_at: string | null;
          due_day: string | null;
          id: string;
          project_id: string;
          team_id: string;
          title: string;
          updated_at: string;
        };
        Insert: {
          assignee_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          done_at?: string | null;
          due_day?: string | null;
          id?: string;
          project_id: string;
          team_id: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          assignee_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          done_at?: string | null;
          due_day?: string | null;
          id?: string;
          project_id?: string;
          team_id?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      billing_customers: {
        Row: {
          created_at: string;
          id: string;
          provider: string;
          provider_ref: string;
          user_id: string | null;
        };
        Insert: {
          created_at?: string;
          id?: string;
          provider: string;
          provider_ref: string;
          user_id?: string | null;
        };
        Update: {
          created_at?: string;
          id?: string;
          provider?: string;
          provider_ref?: string;
          user_id?: string | null;
        };
        Relationships: [];
      };
      billing_events: {
        Row: {
          body_hash: string;
          event_ref: string;
          happened_at: string;
          kind: string;
          outcome: string;
          payment_ref: string | null;
          provider: string;
          received_at: string;
          refunded_amount: number | null;
          subscription_ref: string | null;
        };
        Insert: {
          body_hash: string;
          event_ref: string;
          happened_at: string;
          kind: string;
          outcome?: string;
          payment_ref?: string | null;
          provider: string;
          received_at?: string;
          refunded_amount?: number | null;
          subscription_ref?: string | null;
        };
        Update: {
          body_hash?: string;
          event_ref?: string;
          happened_at?: string;
          kind?: string;
          outcome?: string;
          payment_ref?: string | null;
          provider?: string;
          received_at?: string;
          refunded_amount?: number | null;
          subscription_ref?: string | null;
        };
        Relationships: [];
      };
      billing_payments: {
        Row: {
          amount: number;
          created_at: string;
          currency: string;
          id: string;
          invoice_ref: string | null;
          paid_at: string;
          period_end: string | null;
          period_start: string | null;
          provider: string;
          provider_ref: string;
          refunded_amount: number;
          status: string;
          subscription_id: string;
          updated_at: string;
          user_id: string | null;
        };
        Insert: {
          amount: number;
          created_at?: string;
          currency: string;
          id?: string;
          invoice_ref?: string | null;
          paid_at: string;
          period_end?: string | null;
          period_start?: string | null;
          provider: string;
          provider_ref: string;
          refunded_amount?: number;
          status: string;
          subscription_id: string;
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          amount?: number;
          created_at?: string;
          currency?: string;
          id?: string;
          invoice_ref?: string | null;
          paid_at?: string;
          period_end?: string | null;
          period_start?: string | null;
          provider?: string;
          provider_ref?: string;
          refunded_amount?: number;
          status?: string;
          subscription_id?: string;
          updated_at?: string;
          user_id?: string | null;
        };
        Relationships: [];
      };
      billing_subscriptions: {
        Row: {
          amount: number;
          checked_at: string | null;
          checkout_expires_at: string | null;
          checkout_url: string | null;
          created_at: string;
          currency: string;
          ended_at: string | null;
          id: string;
          mode: string;
          period_end: string | null;
          period_start: string | null;
          plan: string;
          provider: string;
          provider_plan: string;
          provider_ref: string | null;
          status: string;
          status_at: string;
          updated_at: string;
          user_id: string | null;
        };
        Insert: {
          amount: number;
          checked_at?: string | null;
          checkout_expires_at?: string | null;
          checkout_url?: string | null;
          created_at?: string;
          currency: string;
          ended_at?: string | null;
          id?: string;
          mode: string;
          period_end?: string | null;
          period_start?: string | null;
          plan: string;
          provider: string;
          provider_plan: string;
          provider_ref?: string | null;
          status?: string;
          status_at?: string;
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          amount?: number;
          checked_at?: string | null;
          checkout_expires_at?: string | null;
          checkout_url?: string | null;
          created_at?: string;
          currency?: string;
          ended_at?: string | null;
          id?: string;
          mode?: string;
          period_end?: string | null;
          period_start?: string | null;
          plan?: string;
          provider?: string;
          provider_plan?: string;
          provider_ref?: string | null;
          status?: string;
          status_at?: string;
          updated_at?: string;
          user_id?: string | null;
        };
        Relationships: [];
      };
      calendar_entries: {
        Row: {
          client_id: string;
          created_at: string;
          film_day: string | null;
          film_minutes: number | null;
          id: string;
          idea: Json | null;
          notes: string;
          platform: string | null;
          post_day: string | null;
          post_time: string | null;
          project_id: string | null;
          purpose: string | null;
          script_id: string | null;
          status: string;
          team_id: string | null;
          time_zone: string | null;
          title: string;
          updated_at: string;
          user_id: string | null;
        };
        Insert: {
          client_id?: string;
          created_at?: string;
          film_day?: string | null;
          film_minutes?: number | null;
          id?: string;
          idea?: Json | null;
          notes?: string;
          platform?: string | null;
          post_day?: string | null;
          post_time?: string | null;
          project_id?: string | null;
          purpose?: string | null;
          script_id?: string | null;
          status?: string;
          team_id?: string | null;
          time_zone?: string | null;
          title: string;
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          client_id?: string;
          created_at?: string;
          film_day?: string | null;
          film_minutes?: number | null;
          id?: string;
          idea?: Json | null;
          notes?: string;
          platform?: string | null;
          post_day?: string | null;
          post_time?: string | null;
          project_id?: string | null;
          purpose?: string | null;
          script_id?: string | null;
          status?: string;
          team_id?: string | null;
          time_zone?: string | null;
          title?: string;
          updated_at?: string;
          user_id?: string | null;
        };
        Relationships: [];
      };
      comments: {
        Row: {
          author_id: string | null;
          body: string;
          created_at: string;
          guest_name: string | null;
          id: string;
          link_id: string | null;
          project_id: string | null;
          resolved_at: string | null;
          scene_id: string | null;
          script_id: string | null;
          team_id: string;
        };
        Insert: {
          author_id?: string | null;
          body: string;
          created_at?: string;
          guest_name?: string | null;
          id?: string;
          link_id?: string | null;
          project_id?: string | null;
          resolved_at?: string | null;
          scene_id?: string | null;
          script_id?: string | null;
          team_id: string;
        };
        Update: {
          author_id?: string | null;
          body?: string;
          created_at?: string;
          guest_name?: string | null;
          id?: string;
          link_id?: string | null;
          project_id?: string | null;
          resolved_at?: string | null;
          scene_id?: string | null;
          script_id?: string | null;
          team_id?: string;
        };
        Relationships: [];
      };
      creator_profiles: {
        Row: {
          audience_interests: string[];
          audience_level: string | null;
          audience_problems: string;
          bio: string;
          common_phrases: string[];
          content_format: string | null;
          content_goals: string[];
          content_pillars: string[];
          created_at: string;
          creator_name: string;
          creator_type: string | null;
          example_content: Json;
          id: string;
          is_primary: boolean;
          niche: string;
          personality: string[];
          preferred_hook_duration: number | null;
          preferred_languages: string[];
          preferred_platforms: string[];
          preferred_tone: string | null;
          sub_niches: string[];
          target_audience: string;
          team_id: string | null;
          updated_at: string;
          user_id: string | null;
          words_to_avoid: string[];
          writing_style: string;
        };
        Insert: {
          audience_interests?: string[];
          audience_level?: string | null;
          audience_problems?: string;
          bio?: string;
          common_phrases?: string[];
          content_format?: string | null;
          content_goals?: string[];
          content_pillars?: string[];
          created_at?: string;
          creator_name?: string;
          creator_type?: string | null;
          example_content?: Json;
          id?: string;
          is_primary?: boolean;
          niche?: string;
          personality?: string[];
          preferred_hook_duration?: number | null;
          preferred_languages?: string[];
          preferred_platforms?: string[];
          preferred_tone?: string | null;
          sub_niches?: string[];
          target_audience?: string;
          team_id?: string | null;
          updated_at?: string;
          user_id?: string | null;
          words_to_avoid?: string[];
          writing_style?: string;
        };
        Update: {
          audience_interests?: string[];
          audience_level?: string | null;
          audience_problems?: string;
          bio?: string;
          common_phrases?: string[];
          content_format?: string | null;
          content_goals?: string[];
          content_pillars?: string[];
          created_at?: string;
          creator_name?: string;
          creator_type?: string | null;
          example_content?: Json;
          id?: string;
          is_primary?: boolean;
          niche?: string;
          personality?: string[];
          preferred_hook_duration?: number | null;
          preferred_languages?: string[];
          preferred_platforms?: string[];
          preferred_tone?: string | null;
          sub_niches?: string[];
          target_audience?: string;
          team_id?: string | null;
          updated_at?: string;
          user_id?: string | null;
          words_to_avoid?: string[];
          writing_style?: string;
        };
        Relationships: [];
      };
      deal_contacts: {
        Row: {
          created_at: string;
          email: string;
          id: string;
          name: string;
          notes: string;
          phone: string;
          role: string;
          team_id: string | null;
          updated_at: string;
          user_id: string | null;
        };
        Insert: {
          created_at?: string;
          email?: string;
          id?: string;
          name: string;
          notes?: string;
          phone?: string;
          role?: string;
          team_id?: string | null;
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          created_at?: string;
          email?: string;
          id?: string;
          name?: string;
          notes?: string;
          phone?: string;
          role?: string;
          team_id?: string | null;
          updated_at?: string;
          user_id?: string | null;
        };
        Relationships: [];
      };
      deal_deliverables: {
        Row: {
          created_at: string;
          deal_id: string;
          delivered_day: string | null;
          details: string;
          due_day: string | null;
          id: string;
          link: string;
          platform: string | null;
          project_id: string | null;
          script_id: string | null;
          status: string;
          team_id: string | null;
          title: string;
          updated_at: string;
          user_id: string | null;
        };
        Insert: {
          created_at?: string;
          deal_id: string;
          delivered_day?: string | null;
          details?: string;
          due_day?: string | null;
          id?: string;
          link?: string;
          platform?: string | null;
          project_id?: string | null;
          script_id?: string | null;
          status?: string;
          team_id?: string | null;
          title: string;
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          created_at?: string;
          deal_id?: string;
          delivered_day?: string | null;
          details?: string;
          due_day?: string | null;
          id?: string;
          link?: string;
          platform?: string | null;
          project_id?: string | null;
          script_id?: string | null;
          status?: string;
          team_id?: string | null;
          title?: string;
          updated_at?: string;
          user_id?: string | null;
        };
        Relationships: [];
      };
      deal_fees: {
        Row: {
          amount: number;
          created_at: string;
          currency: string;
          deal_id: string;
          team_id: string | null;
          updated_at: string;
          user_id: string | null;
        };
        Insert: {
          amount: number;
          created_at?: string;
          currency: string;
          deal_id: string;
          team_id?: string | null;
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          amount?: number;
          created_at?: string;
          currency?: string;
          deal_id?: string;
          team_id?: string | null;
          updated_at?: string;
          user_id?: string | null;
        };
        Relationships: [];
      };
      deal_payments: {
        Row: {
          amount: number;
          created_at: string;
          currency: string;
          deal_id: string;
          due_day: string | null;
          id: string;
          invoice_number: string;
          invoiced_day: string | null;
          label: string;
          paid_day: string | null;
          status: string;
          team_id: string | null;
          updated_at: string;
          user_id: string | null;
        };
        Insert: {
          amount: number;
          created_at?: string;
          currency: string;
          deal_id: string;
          due_day?: string | null;
          id?: string;
          invoice_number?: string;
          invoiced_day?: string | null;
          label?: string;
          paid_day?: string | null;
          status?: string;
          team_id?: string | null;
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          amount?: number;
          created_at?: string;
          currency?: string;
          deal_id?: string;
          due_day?: string | null;
          id?: string;
          invoice_number?: string;
          invoiced_day?: string | null;
          label?: string;
          paid_day?: string | null;
          status?: string;
          team_id?: string | null;
          updated_at?: string;
          user_id?: string | null;
        };
        Relationships: [];
      };
      deals: {
        Row: {
          brand: string;
          brief: string;
          contact_id: string | null;
          created_at: string;
          end_day: string | null;
          id: string;
          next_day: string | null;
          next_step: string;
          notes: string;
          stage: string;
          start_day: string | null;
          team_id: string | null;
          title: string;
          updated_at: string;
          user_id: string | null;
        };
        Insert: {
          brand: string;
          brief?: string;
          contact_id?: string | null;
          created_at?: string;
          end_day?: string | null;
          id?: string;
          next_day?: string | null;
          next_step?: string;
          notes?: string;
          stage?: string;
          start_day?: string | null;
          team_id?: string | null;
          title?: string;
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          brand?: string;
          brief?: string;
          contact_id?: string | null;
          created_at?: string;
          end_day?: string | null;
          id?: string;
          next_day?: string | null;
          next_step?: string;
          notes?: string;
          stage?: string;
          start_day?: string | null;
          team_id?: string | null;
          title?: string;
          updated_at?: string;
          user_id?: string | null;
        };
        Relationships: [];
      };
      generation_history: {
        Row: {
          client_id: string;
          created_at: string;
          id: string;
          input_data: Json;
          mode: string;
          project_id: string | null;
          result_data: Json;
          user_id: string;
        };
        Insert: {
          client_id?: string;
          created_at?: string;
          id?: string;
          input_data: Json;
          mode: string;
          project_id?: string | null;
          result_data: Json;
          user_id?: string;
        };
        Update: {
          client_id?: string;
          created_at?: string;
          id?: string;
          input_data?: Json;
          mode?: string;
          project_id?: string | null;
          result_data?: Json;
          user_id?: string;
        };
        Relationships: [];
      };
      media_kits: {
        Row: {
          content: Json;
          created_at: string;
          creator_profile_id: string | null;
          id: string;
          revision: number;
          team_id: string | null;
          updated_at: string;
          user_id: string | null;
        };
        Insert: {
          content?: Json;
          created_at?: string;
          creator_profile_id?: string | null;
          id?: string;
          revision?: number;
          team_id?: string | null;
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          content?: Json;
          created_at?: string;
          creator_profile_id?: string | null;
          id?: string;
          revision?: number;
          team_id?: string | null;
          updated_at?: string;
          user_id?: string | null;
        };
        Relationships: [];
      };
      metric_snapshots: {
        Row: {
          comments: number | null;
          created_at: string;
          followers: number | null;
          likes: number | null;
          measured_on: string;
          saves: number | null;
          shares: number | null;
          source: string;
          updated_at: string;
          user_id: string;
          video_id: string;
          views: number | null;
          watch_seconds: number | null;
          watched_percent: number | null;
        };
        Insert: {
          comments?: number | null;
          created_at?: string;
          followers?: number | null;
          likes?: number | null;
          measured_on: string;
          saves?: number | null;
          shares?: number | null;
          source?: string;
          updated_at?: string;
          user_id?: string;
          video_id: string;
          views?: number | null;
          watch_seconds?: number | null;
          watched_percent?: number | null;
        };
        Update: {
          comments?: number | null;
          created_at?: string;
          followers?: number | null;
          likes?: number | null;
          measured_on?: string;
          saves?: number | null;
          shares?: number | null;
          source?: string;
          updated_at?: string;
          user_id?: string;
          video_id?: string;
          views?: number | null;
          watch_seconds?: number | null;
          watched_percent?: number | null;
        };
        Relationships: [];
      };
      posted_videos: {
        Row: {
          calendar_entry_id: string | null;
          client_id: string;
          created_at: string;
          framework: string;
          hook: string;
          id: string;
          platform: string;
          posted_on: string;
          project_id: string | null;
          purpose: string | null;
          script_id: string | null;
          seconds: number | null;
          title: string;
          updated_at: string;
          url: string;
          user_id: string;
          verdict: string | null;
        };
        Insert: {
          calendar_entry_id?: string | null;
          client_id?: string;
          created_at?: string;
          framework?: string;
          hook?: string;
          id?: string;
          platform: string;
          posted_on: string;
          project_id?: string | null;
          purpose?: string | null;
          script_id?: string | null;
          seconds?: number | null;
          title: string;
          updated_at?: string;
          url?: string;
          user_id?: string;
          verdict?: string | null;
        };
        Update: {
          calendar_entry_id?: string | null;
          client_id?: string;
          created_at?: string;
          framework?: string;
          hook?: string;
          id?: string;
          platform?: string;
          posted_on?: string;
          project_id?: string | null;
          purpose?: string | null;
          script_id?: string | null;
          seconds?: number | null;
          title?: string;
          updated_at?: string;
          url?: string;
          user_id?: string;
          verdict?: string | null;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          avatar_path: string | null;
          created_at: string;
          full_name: string;
          id: string;
          onboarding_completed: boolean;
          onboarding_step: number;
          updated_at: string;
          username: string | null;
        };
        Insert: {
          avatar_path?: string | null;
          created_at?: string;
          full_name?: string;
          id: string;
          onboarding_completed?: boolean;
          onboarding_step?: number;
          updated_at?: string;
          username?: string | null;
        };
        Update: {
          avatar_path?: string | null;
          created_at?: string;
          full_name?: string;
          id?: string;
          onboarding_completed?: boolean;
          onboarding_step?: number;
          updated_at?: string;
          username?: string | null;
        };
        Relationships: [];
      };
      project_hooks: {
        Row: {
          created_at: string;
          framework: string;
          hook_text: string;
          hook_window: number | null;
          id: string;
          is_selected: boolean;
          language: string | null;
          on_screen_text: string;
          platform: string;
          project_id: string;
          reasoning: string;
          scores: Json | null;
          team_id: string | null;
          text_hash: string | null;
          updated_at: string;
          user_id: string | null;
          visual_direction: string;
        };
        Insert: {
          created_at?: string;
          framework?: string;
          hook_text: string;
          hook_window?: number | null;
          id?: string;
          is_selected?: boolean;
          language?: string | null;
          on_screen_text?: string;
          platform: string;
          project_id: string;
          reasoning?: string;
          scores?: Json | null;
          team_id?: string | null;
          text_hash?: never;
          updated_at?: string;
          user_id?: string | null;
          visual_direction?: string;
        };
        Update: {
          created_at?: string;
          framework?: string;
          hook_text?: string;
          hook_window?: number | null;
          id?: string;
          is_selected?: boolean;
          language?: string | null;
          on_screen_text?: string;
          platform?: string;
          project_id?: string;
          reasoning?: string;
          scores?: Json | null;
          team_id?: string | null;
          text_hash?: never;
          updated_at?: string;
          user_id?: string | null;
          visual_direction?: string;
        };
        Relationships: [];
      };
      projects: {
        Row: {
          archived_at: string | null;
          content_type: string;
          created_at: string;
          creator_profile_id: string | null;
          description: string;
          id: string;
          is_favorite: boolean;
          notes: string;
          origin_id: string | null;
          original_idea: string;
          platform: string;
          status: string;
          team_id: string | null;
          title: string;
          updated_at: string;
          user_id: string | null;
        };
        Insert: {
          archived_at?: string | null;
          content_type?: string;
          created_at?: string;
          creator_profile_id?: string | null;
          description?: string;
          id?: string;
          is_favorite?: boolean;
          notes?: string;
          origin_id?: string | null;
          original_idea?: string;
          platform: string;
          status?: string;
          team_id?: string | null;
          title: string;
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          archived_at?: string | null;
          content_type?: string;
          created_at?: string;
          creator_profile_id?: string | null;
          description?: string;
          id?: string;
          is_favorite?: boolean;
          notes?: string;
          origin_id?: string | null;
          original_idea?: string;
          platform?: string;
          status?: string;
          team_id?: string | null;
          title?: string;
          updated_at?: string;
          user_id?: string | null;
        };
        Relationships: [];
      };
      publish_sets: {
        Row: {
          client_id: string;
          created_at: string;
          id: string;
          language: string;
          revision: number;
          script_id: string | null;
          team_id: string | null;
          title: string;
          transcript: string;
          updated_at: string;
          user_id: string | null;
          versions: Json;
        };
        Insert: {
          client_id?: string;
          created_at?: string;
          id?: string;
          language?: string;
          revision?: number;
          script_id?: string | null;
          team_id?: string | null;
          title?: string;
          transcript?: string;
          updated_at?: string;
          user_id?: string | null;
          versions?: Json;
        };
        Update: {
          client_id?: string;
          created_at?: string;
          id?: string;
          language?: string;
          revision?: number;
          script_id?: string | null;
          team_id?: string | null;
          title?: string;
          transcript?: string;
          updated_at?: string;
          user_id?: string | null;
          versions?: Json;
        };
        Relationships: [];
      };
      research_sources: {
        Row: {
          body: string;
          client_id: string;
          created_at: string;
          id: string;
          kind: string;
          origin: string;
          project_id: string | null;
          read_at: string | null;
          read_day: string | null;
          read_proof: string | null;
          script_id: string | null;
          source_day: string | null;
          team_id: string | null;
          title: string;
          topic: string | null;
          updated_at: string;
          url: string | null;
          user_id: string | null;
        };
        Insert: {
          body?: string;
          client_id?: string;
          created_at?: string;
          id?: string;
          kind: string;
          origin?: string;
          project_id?: string | null;
          read_at?: string | null;
          read_day?: string | null;
          read_proof?: string | null;
          script_id?: string | null;
          source_day?: string | null;
          team_id?: string | null;
          title?: string;
          topic?: string | null;
          updated_at?: string;
          url?: string | null;
          user_id?: string | null;
        };
        Update: {
          body?: string;
          client_id?: string;
          created_at?: string;
          id?: string;
          kind?: string;
          origin?: string;
          project_id?: string | null;
          read_at?: string | null;
          read_day?: string | null;
          read_proof?: string | null;
          script_id?: string | null;
          source_day?: string | null;
          team_id?: string | null;
          title?: string;
          topic?: string | null;
          updated_at?: string;
          url?: string | null;
          user_id?: string | null;
        };
        Relationships: [];
      };
      review_links: {
        Row: {
          can_approve: boolean;
          can_comment: boolean;
          client_name: string;
          created_at: string;
          created_by: string | null;
          expires_at: string;
          id: string;
          last_opened_at: string | null;
          project_id: string | null;
          revoked_at: string | null;
          script_id: string | null;
          team_id: string;
          token_hash: string;
        };
        Insert: {
          can_approve?: boolean;
          can_comment?: boolean;
          client_name: string;
          created_at?: string;
          created_by?: string | null;
          expires_at: string;
          id?: string;
          last_opened_at?: string | null;
          project_id?: string | null;
          revoked_at?: string | null;
          script_id?: string | null;
          team_id: string;
          token_hash: string;
        };
        Update: {
          can_approve?: boolean;
          can_comment?: boolean;
          client_name?: string;
          created_at?: string;
          created_by?: string | null;
          expires_at?: string;
          id?: string;
          last_opened_at?: string | null;
          project_id?: string | null;
          revoked_at?: string | null;
          script_id?: string | null;
          team_id?: string;
          token_hash?: string;
        };
        Relationships: [];
      };
      reviews: {
        Row: {
          asked_by: string | null;
          asked_note: string;
          content: Json;
          created_at: string;
          decided_at: string | null;
          decided_by: string | null;
          guest_name: string | null;
          id: string;
          link_id: string | null;
          note: string;
          script_id: string;
          status: string;
          team_id: string;
          text_hash: string;
        };
        Insert: {
          asked_by?: string | null;
          asked_note?: string;
          content: Json;
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          guest_name?: string | null;
          id?: string;
          link_id?: string | null;
          note?: string;
          script_id: string;
          status?: string;
          team_id: string;
          text_hash: string;
        };
        Update: {
          asked_by?: string | null;
          asked_note?: string;
          content?: Json;
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          guest_name?: string | null;
          id?: string;
          link_id?: string | null;
          note?: string;
          script_id?: string;
          status?: string;
          team_id?: string;
          text_hash?: string;
        };
        Relationships: [];
      };
      saved_hooks: {
        Row: {
          created_at: string;
          framework: string;
          hook_text: string;
          id: string;
          labels: string;
          metadata: Json;
          platform: string;
          text_hash: string | null;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          framework?: string;
          hook_text: string;
          id?: string;
          labels?: string;
          metadata?: Json;
          platform: string;
          text_hash?: never;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          created_at?: string;
          framework?: string;
          hook_text?: string;
          id?: string;
          labels?: string;
          metadata?: Json;
          platform?: string;
          text_hash?: never;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      saved_ideas: {
        Row: {
          angle: string;
          because: string;
          check_numbers: string[];
          client_id: string;
          created_at: string;
          effort: string;
          facts: string;
          fill_in: string;
          format: string;
          goal: string | null;
          hook: string;
          id: string;
          language: string | null;
          platform: string | null;
          project_id: string | null;
          series: string;
          shots: string[];
          team_id: string | null;
          title: string;
          updated_at: string;
          user_id: string | null;
        };
        Insert: {
          angle?: string;
          because?: string;
          check_numbers?: string[];
          client_id?: string;
          created_at?: string;
          effort?: string;
          facts?: string;
          fill_in?: string;
          format?: string;
          goal?: string | null;
          hook?: string;
          id?: string;
          language?: string | null;
          platform?: string | null;
          project_id?: string | null;
          series?: string;
          shots?: string[];
          team_id?: string | null;
          title: string;
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          angle?: string;
          because?: string;
          check_numbers?: string[];
          client_id?: string;
          created_at?: string;
          effort?: string;
          facts?: string;
          fill_in?: string;
          format?: string;
          goal?: string | null;
          hook?: string;
          id?: string;
          language?: string | null;
          platform?: string | null;
          project_id?: string | null;
          series?: string;
          shots?: string[];
          team_id?: string | null;
          title?: string;
          updated_at?: string;
          user_id?: string | null;
        };
        Relationships: [];
      };
      script_productions: {
        Row: {
          created_at: string;
          plan: Json;
          progress: Json;
          revision: number;
          script_id: string;
          team_id: string | null;
          updated_at: string;
          user_id: string | null;
        };
        Insert: {
          created_at?: string;
          plan?: Json;
          progress?: Json;
          revision?: number;
          script_id: string;
          team_id?: string | null;
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          created_at?: string;
          plan?: Json;
          progress?: Json;
          revision?: number;
          script_id?: string;
          team_id?: string | null;
          updated_at?: string;
          user_id?: string | null;
        };
        Relationships: [];
      };
      script_versions: {
        Row: {
          content: Json;
          created_at: string;
          id: string;
          reason: string;
          script_id: string;
          team_id: string | null;
          user_id: string | null;
        };
        Insert: {
          content: Json;
          created_at?: string;
          id?: string;
          reason: string;
          script_id: string;
          team_id?: string | null;
          user_id?: string | null;
        };
        Update: {
          content?: Json;
          created_at?: string;
          id?: string;
          reason?: string;
          script_id?: string;
          team_id?: string | null;
          user_id?: string | null;
        };
        Relationships: [];
      };
      scripts: {
        Row: {
          brief: Json;
          client_id: string;
          created_at: string;
          id: string;
          language: string;
          platform: string;
          project_id: string | null;
          revision: number;
          scenes: Json;
          status: string;
          target_seconds: number;
          team_id: string | null;
          text_hash: string;
          title: string;
          updated_at: string;
          user_id: string | null;
        };
        Insert: {
          brief?: Json;
          client_id?: string;
          created_at?: string;
          id?: string;
          language: string;
          platform: string;
          project_id?: string | null;
          revision?: number;
          scenes?: Json;
          status?: string;
          target_seconds?: number;
          team_id?: string | null;
          text_hash?: never;
          title: string;
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          brief?: Json;
          client_id?: string;
          created_at?: string;
          id?: string;
          language?: string;
          platform?: string;
          project_id?: string | null;
          revision?: number;
          scenes?: Json;
          status?: string;
          target_seconds?: number;
          team_id?: string | null;
          text_hash?: never;
          title?: string;
          updated_at?: string;
          user_id?: string | null;
        };
        Relationships: [];
      };
      team_activity: {
        Row: {
          actor_id: string | null;
          created_at: string;
          details: Json;
          id: string;
          kind: string;
          project_id: string | null;
          script_id: string | null;
          team_id: string;
        };
        Insert: {
          actor_id?: string | null;
          created_at?: string;
          details?: Json;
          id?: string;
          kind: string;
          project_id?: string | null;
          script_id?: string | null;
          team_id: string;
        };
        Update: {
          actor_id?: string | null;
          created_at?: string;
          details?: Json;
          id?: string;
          kind?: string;
          project_id?: string | null;
          script_id?: string | null;
          team_id?: string;
        };
        Relationships: [];
      };
      team_invitations: {
        Row: {
          accepted_at: string | null;
          created_at: string;
          email: string;
          expires_at: string;
          id: string;
          invited_by: string | null;
          mails_sent: number;
          revoked_at: string | null;
          role: string;
          team_id: string;
          token_hash: string;
        };
        Insert: {
          accepted_at?: string | null;
          created_at?: string;
          email: string;
          expires_at?: string;
          id?: string;
          invited_by?: string | null;
          mails_sent?: number;
          revoked_at?: string | null;
          role: string;
          team_id: string;
          token_hash: string;
        };
        Update: {
          accepted_at?: string | null;
          created_at?: string;
          email?: string;
          expires_at?: string;
          id?: string;
          invited_by?: string | null;
          mails_sent?: number;
          revoked_at?: string | null;
          role?: string;
          team_id?: string;
          token_hash?: string;
        };
        Relationships: [];
      };
      team_members: {
        Row: {
          created_at: string;
          role: string;
          team_id: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          role: string;
          team_id: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          role?: string;
          team_id?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      teams: {
        Row: {
          created_at: string;
          id: string;
          name: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          name: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          name?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      user_preferences: {
        Row: {
          created_at: string;
          default_hook_window: number | null;
          default_language: string | null;
          default_platform: string | null;
          save_history: boolean;
          save_results: boolean | null;
          theme: string;
          time_zone: string | null;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          default_hook_window?: number | null;
          default_language?: string | null;
          default_platform?: string | null;
          save_history?: boolean;
          save_results?: boolean | null;
          theme?: string;
          time_zone?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          created_at?: string;
          default_hook_window?: number | null;
          default_language?: string | null;
          default_platform?: string | null;
          save_history?: boolean;
          save_results?: boolean | null;
          theme?: string;
          time_zone?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      voice_profiles: {
        Row: {
          agreed_at: string;
          revision: number;
          updated_at: string;
          user_id: string;
          voice: Json;
        };
        Insert: {
          agreed_at?: string;
          revision?: number;
          updated_at?: string;
          user_id?: string;
          voice: Json;
        };
        Update: {
          agreed_at?: string;
          revision?: number;
          updated_at?: string;
          user_id?: string;
          voice?: Json;
        };
        Relationships: [];
      };
    };
    Views: Record<never, never>;
    Functions: {
      accept_invitation: {
        Args: { token: string };
        Returns: Json;
      };
      ask_review: {
        Args: { script: string; message?: string };
        Returns: undefined;
      };
      billing_access: {
        Args: { p_user: string };
        Returns: Json;
      };
      billing_apply: {
        Args: { p_event: Json };
        Returns: string;
      };
      billing_attach: {
        Args: {
          p_user: string;
          p_id: string;
          p_provider_ref: string;
          p_checkout_url: string;
          p_expires_at: string;
        };
        Returns: undefined;
      };
      billing_find: {
        Args: { p_user: string; p_id: string; p_check: boolean };
        Returns: Json;
      };
      billing_overview: {
        Args: { p_user: string };
        Returns: Json;
      };
      billing_start: {
        Args: {
          p_user: string;
          p_provider: string;
          p_mode: string;
          p_plan: string;
          p_provider_plan: string;
          p_amount: number;
          p_currency: string;
        };
        Returns: Json;
      };
      billing_sync: {
        Args: { p_user: string; p_id: string; p_said: Json };
        Returns: undefined;
      };
      comment_on_review: {
        Args: {
          token: string;
          author: string;
          body: string;
          script?: string;
          scene?: string;
        };
        Returns: Json;
      };
      copy_project: {
        Args: {
          source_project: string;
          target_team?: string;
          remove_source?: boolean;
        };
        Returns: string;
      };
      create_review_link: {
        Args: {
          team: string;
          client: string;
          days: number;
          project?: string;
          script?: string;
          allow_comments?: boolean;
          allow_approval?: boolean;
        };
        Returns: Json;
      };
      create_team: {
        Args: { team_name: string };
        Returns: string;
      };
      decide_on_review: {
        Args: {
          token: string;
          author: string;
          script: string;
          decision: string;
          message: string;
          seen_text: string;
        };
        Returns: Json;
      };
      decide_review: {
        Args: {
          script: string;
          decision: string;
          message: string;
          seen_text: string;
        };
        Returns: Json;
      };
      duplicate_project: {
        Args: { source_project: string };
        Returns: string;
      };
      invitation_mail: {
        Args: { token: string };
        Returns: Json;
      };
      invite_member: {
        Args: { team: string; address: string; new_role: string };
        Returns: Json;
      };
      list_teams: {
        Args: Record<string, never>;
        Returns: Json;
      };
      open_review: {
        Args: { token: string };
        Returns: Json;
      };
      read_invitation: {
        Args: { token: string };
        Returns: Json;
      };
      remove_member: {
        Args: { team: string; member: string };
        Returns: undefined;
      };
      revoke_invitation: {
        Args: { invitation: string };
        Returns: undefined;
      };
      revoke_review_link: {
        Args: { link: string };
        Returns: undefined;
      };
      select_project_hook: {
        Args: { target_project: string; target_hook?: string };
        Returns: undefined;
      };
      set_member_role: {
        Args: { team: string; member: string; new_role: string };
        Returns: undefined;
      };
      team_people: {
        Args: { team: string };
        Returns: Json;
      };
      transfer_team: {
        Args: { team: string; new_owner: string };
        Returns: undefined;
      };
    };
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
};

type Tables = Database['public']['Tables'];
export type Row<T extends keyof Tables> = Tables[T]['Row'];
export type Insert<T extends keyof Tables> = Tables[T]['Insert'];
export type Update<T extends keyof Tables> = Tables[T]['Update'];
