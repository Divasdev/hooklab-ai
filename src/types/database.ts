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
          updated_at: string;
          user_id: string;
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
          updated_at?: string;
          user_id?: string;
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
          updated_at?: string;
          user_id?: string;
          words_to_avoid?: string[];
          writing_style?: string;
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
          text_hash: string | null;
          updated_at: string;
          user_id: string;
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
          text_hash?: never;
          updated_at?: string;
          user_id?: string;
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
          text_hash?: never;
          updated_at?: string;
          user_id?: string;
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
          original_idea: string;
          platform: string;
          status: string;
          title: string;
          updated_at: string;
          user_id: string;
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
          original_idea?: string;
          platform: string;
          status?: string;
          title: string;
          updated_at?: string;
          user_id?: string;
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
          original_idea?: string;
          platform?: string;
          status?: string;
          title?: string;
          updated_at?: string;
          user_id?: string;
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
      user_preferences: {
        Row: {
          created_at: string;
          default_hook_window: number | null;
          default_language: string | null;
          default_platform: string | null;
          save_history: boolean;
          theme: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          default_hook_window?: number | null;
          default_language?: string | null;
          default_platform?: string | null;
          save_history?: boolean;
          theme?: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          created_at?: string;
          default_hook_window?: number | null;
          default_language?: string | null;
          default_platform?: string | null;
          save_history?: boolean;
          theme?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<never, never>;
    Functions: {
      duplicate_project: {
        Args: { source_project: string };
        Returns: string;
      };
      select_project_hook: {
        Args: { target_project: string; target_hook?: string };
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
