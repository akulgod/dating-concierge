export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: { extensions?: Json; operationName?: string; query?: string; variables?: Json };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      account_interests: {
        Row: {
          interests: string[];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          interests: string[];
          user_id: string;
        };
        Update: {
          interests?: string[];
          user_id?: string;
        };
        Relationships: [];
      };
      account_profiles: {
        Row: {
          created_at: string;
          id: string;
          interests: string[] | null;
          kind: string;
          name: string;
          name_key: string;
          source: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          interests?: string[] | null;
          kind: string;
          name: string;
          name_key: string;
          source?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          interests?: string[] | null;
          kind?: string;
          name?: string;
          name_key?: string;
          source?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      activities: {
        Row: {
          active: boolean;
          blurb: string;
          category: string;
          created_at: string;
          emoji: string;
          id: string;
          position: number;
          slug: string;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          blurb: string;
          category: string;
          created_at?: string;
          emoji: string;
          id?: string;
          position: number;
          slug: string;
          title: string;
        };
        Update: {
          active?: boolean;
          blurb?: string;
          category?: string;
          created_at?: string;
          emoji?: string;
          id?: string;
          position?: number;
          slug?: string;
          title?: string;
        };
        Relationships: [];
      };
      llm_calls: {
        Row: {
          chosen_slugs: string[] | null;
          created_at: string;
          id: string;
          latency_ms: number;
          model: string;
          outcome: string;
          request: NonNullable<Json>;
          response: string | null;
          session_hash: string;
        };
        ComputedFields: never;
        Insert: {
          chosen_slugs?: string[] | null;
          created_at?: string;
          id?: string;
          latency_ms: number;
          model: string;
          outcome: string;
          request: NonNullable<Json>;
          response?: string | null;
          session_hash: string;
        };
        Update: {
          chosen_slugs?: string[] | null;
          created_at?: string;
          id?: string;
          latency_ms?: number;
          model?: string;
          outcome?: string;
          request?: NonNullable<Json>;
          response?: string | null;
          session_hash?: string;
        };
        Relationships: [];
      };
      moved_tokens: {
        Row: {
          session_id: string;
          token_hash: string;
        };
        ComputedFields: never;
        Insert: {
          session_id: string;
          token_hash: string;
        };
        Update: {
          session_id?: string;
          token_hash?: string;
        };
        Relationships: [
          {
            foreignKeyName: "moved_tokens_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "sessions";
            referencedColumns: ["id"];
          },
        ];
      };
      participants: {
        Row: {
          created_at: string;
          finished_at: string | null;
          id: string;
          role: string;
          round2_finished_at: string | null;
          session_id: string;
          token_hash: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          finished_at?: string | null;
          id?: string;
          role: string;
          round2_finished_at?: string | null;
          session_id: string;
          token_hash: string;
        };
        Update: {
          created_at?: string;
          finished_at?: string | null;
          id?: string;
          role?: string;
          round2_finished_at?: string | null;
          session_id?: string;
          token_hash?: string;
        };
        Relationships: [
          {
            foreignKeyName: "participants_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "sessions";
            referencedColumns: ["id"];
          },
        ];
      };
      password_attempts: {
        Row: {
          attempted_at: string;
          id: number;
          key_hash: string;
        };
        ComputedFields: never;
        Insert: {
          attempted_at?: string;
          id?: never;
          key_hash: string;
        };
        Update: {
          attempted_at?: string;
          id?: never;
          key_hash?: string;
        };
        Relationships: [];
      };
      picks: {
        Row: {
          categories: string[];
          created_at: string;
          deck: string[] | null;
          free_text: string | null;
          matched_ids: string[] | null;
          participant_id: string;
          place_query: string | null;
        };
        ComputedFields: never;
        Insert: {
          categories: string[];
          created_at?: string;
          deck?: string[] | null;
          free_text?: string | null;
          matched_ids?: string[] | null;
          participant_id: string;
          place_query?: string | null;
        };
        Update: {
          categories?: string[];
          created_at?: string;
          deck?: string[] | null;
          free_text?: string | null;
          matched_ids?: string[] | null;
          participant_id?: string;
          place_query?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "picks_participant_id_fkey";
            columns: ["participant_id"];
            isOneToOne: true;
            referencedRelation: "participants";
            referencedColumns: ["id"];
          },
        ];
      };
      plan_handoff_taps: {
        Row: {
          created_at: string;
          id: number;
          kind: string;
          participant_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: never;
          kind: string;
          participant_id: string;
        };
        Update: {
          created_at?: string;
          id?: never;
          kind?: string;
          participant_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "plan_handoff_taps_participant_id_fkey";
            columns: ["participant_id"];
            isOneToOne: false;
            referencedRelation: "participants";
            referencedColumns: ["id"];
          },
        ];
      };
      plan_handoffs: {
        Row: {
          code_hash: string;
          created_at: string;
          kind: string;
          participant_id: string;
        };
        ComputedFields: never;
        Insert: {
          code_hash: string;
          created_at?: string;
          kind: string;
          participant_id: string;
        };
        Update: {
          code_hash?: string;
          created_at?: string;
          kind?: string;
          participant_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "plan_handoffs_participant_id_fkey";
            columns: ["participant_id"];
            isOneToOne: false;
            referencedRelation: "participants";
            referencedColumns: ["id"];
          },
        ];
      };
      plan_match_requests: {
        Row: {
          created_at: string;
          id: number;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: never;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: never;
          user_id?: string;
        };
        Relationships: [];
      };
      pool_cards: {
        Row: {
          created_at: string;
          id: string;
          kind: string;
          place_id: string;
          position: number;
          session_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          kind: string;
          place_id: string;
          position: number;
          session_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          kind?: string;
          place_id?: string;
          position?: number;
          session_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "pool_cards_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "sessions";
            referencedColumns: ["id"];
          },
        ];
      };
      profile_link_taps: {
        Row: {
          created_at: string;
          id: number;
          profile_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: never;
          profile_id: string;
        };
        Update: {
          created_at?: string;
          id?: never;
          profile_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "profile_link_taps_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: false;
            referencedRelation: "account_profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      profile_links: {
        Row: {
          code_hash: string;
          created_at: string;
          expires_at: string;
          profile_id: string;
        };
        ComputedFields: never;
        Insert: {
          code_hash: string;
          created_at?: string;
          expires_at: string;
          profile_id: string;
        };
        Update: {
          code_hash?: string;
          created_at?: string;
          expires_at?: string;
          profile_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "profile_links_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: true;
            referencedRelation: "account_profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      saved_plans: {
        Row: {
          group_size: number;
          id: string;
          match_ids: string[] | null;
          match_kinds: string[] | null;
          match_source: string | null;
          occasion: string | null;
          participant_id: string | null;
          plan_day: string | null;
          saved_at: string;
          time_block: string | null;
          time_end: number | null;
          time_start: number | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          group_size: number;
          id?: string;
          match_ids?: string[] | null;
          match_kinds?: string[] | null;
          match_source?: string | null;
          occasion?: string | null;
          participant_id?: string | null;
          plan_day?: string | null;
          saved_at?: string;
          time_block?: string | null;
          time_end?: number | null;
          time_start?: number | null;
          user_id: string;
        };
        Update: {
          group_size?: number;
          id?: string;
          match_ids?: string[] | null;
          match_kinds?: string[] | null;
          match_source?: string | null;
          occasion?: string | null;
          participant_id?: string | null;
          plan_day?: string | null;
          saved_at?: string;
          time_block?: string | null;
          time_end?: number | null;
          time_start?: number | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "saved_plans_participant_id_fkey";
            columns: ["participant_id"];
            isOneToOne: true;
            referencedRelation: "participants";
            referencedColumns: ["id"];
          },
        ];
      };
      sessions: {
        Row: {
          area_bounds_at: string | null;
          area_east: number | null;
          area_north: number | null;
          area_place_id: string | null;
          area_south: number | null;
          area_text: string | null;
          area_west: number | null;
          chip_set: string;
          code: string;
          created_at: string;
          deck: string[] | null;
          expires_at: string;
          group_size: number;
          id: string;
          mix_in: Json | null;
          occasion: string | null;
          plan_day: string | null;
          pool_claimed_at: string | null;
          pool_status: string | null;
          time_block: string | null;
          time_end: number | null;
          time_start: number | null;
        };
        ComputedFields: never;
        Insert: {
          area_bounds_at?: string | null;
          area_east?: number | null;
          area_north?: number | null;
          area_place_id?: string | null;
          area_south?: number | null;
          area_text?: string | null;
          area_west?: number | null;
          chip_set?: string;
          code: string;
          created_at?: string;
          deck?: string[] | null;
          expires_at?: string;
          group_size?: number;
          id?: string;
          mix_in?: Json | null;
          occasion?: string | null;
          plan_day?: string | null;
          pool_claimed_at?: string | null;
          pool_status?: string | null;
          time_block?: string | null;
          time_end?: number | null;
          time_start?: number | null;
        };
        Update: {
          area_bounds_at?: string | null;
          area_east?: number | null;
          area_north?: number | null;
          area_place_id?: string | null;
          area_south?: number | null;
          area_text?: string | null;
          area_west?: number | null;
          chip_set?: string;
          code?: string;
          created_at?: string;
          deck?: string[] | null;
          expires_at?: string;
          group_size?: number;
          id?: string;
          mix_in?: Json | null;
          occasion?: string | null;
          plan_day?: string | null;
          pool_claimed_at?: string | null;
          pool_status?: string | null;
          time_block?: string | null;
          time_end?: number | null;
          time_start?: number | null;
        };
        Relationships: [];
      };
      swipes: {
        Row: {
          activity_id: string;
          created_at: string;
          liked: boolean;
          participant_id: string;
        };
        ComputedFields: never;
        Insert: {
          activity_id: string;
          created_at?: string;
          liked: boolean;
          participant_id: string;
        };
        Update: {
          activity_id?: string;
          created_at?: string;
          liked?: boolean;
          participant_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "swipes_participant_id_fkey";
            columns: ["participant_id"];
            isOneToOne: false;
            referencedRelation: "participants";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      begin_password_attempt: { Args: { p_key: string }; Returns: number };
      begin_plan_match_request: { Args: { p_user: string }; Returns: boolean };
      begin_plan_save: { Args: { p_code_hash: string; p_participant: string }; Returns: string };
      begin_seat_move: {
        Args: { p_code_hash: string; p_plan: string; p_user: string };
        Returns: {
          code: string;
          result: string;
          session_id: string;
        }[];
      };
      check_profile_link: { Args: { p_code_hash: string }; Returns: boolean };
      create_account_profile: {
        Args: {
          p_interests: string[];
          p_kind: string;
          p_name: string;
          p_name_key: string;
          p_user: string;
        };
        Returns: string;
      };
      create_profile_ask: {
        Args: { p_code_hash: string; p_name: string; p_name_key: string; p_user: string };
        Returns: string;
      };
      decide_pool_built: { Args: { p_cards: Json; p_session_id: string }; Returns: boolean };
      decide_pool_fallback: { Args: { p_session_id: string }; Returns: boolean };
      erase_expired_pick_texts: { Args: Record<PropertyKey, never>; Returns: number };
      erase_old_area_bounds: { Args: Record<PropertyKey, never>; Returns: number };
      fill_pick: {
        Args: {
          p_free_text: string;
          p_matched_ids: string[];
          p_participant_id: string;
          p_place_query: string;
        };
        Returns: boolean;
      };
      forget_password_attempt: { Args: { p_id: number }; Returns: undefined };
      hook_before_user_created: { Args: { event: Json }; Returns: Json };
      interest_ids_ok: { Args: { a: string[] }; Returns: boolean };
      is_distinct_text_array: { Args: { a: string[] }; Returns: boolean };
      list_account_profiles: {
        Args: { p_user: string };
        Returns: {
          id: string;
          interests: string[];
          kind: string;
          link_valid: boolean;
          name: string;
          source: string;
        }[];
      };
      mix_in_ok: { Args: { m: Json }; Returns: boolean };
      plan_match_ids_ok: { Args: { a: string[] }; Returns: boolean };
      plan_snapshot_pending: { Args: { p_session: string }; Returns: boolean };
      profile_name_ok: { Args: { n: string }; Returns: boolean };
      purge_old_llm_calls: { Args: Record<PropertyKey, never>; Returns: number };
      purge_old_password_attempts: { Args: Record<PropertyKey, never>; Returns: number };
      purge_plan_handoffs: { Args: Record<PropertyKey, never>; Returns: number };
      purge_profile_links: { Args: Record<PropertyKey, never>; Returns: number };
      record_plan_matches: {
        Args: { p_ids: string[]; p_kinds: string[]; p_session: string; p_source: string };
        Returns: number;
      };
      redeem_plan_save: {
        Args: { p_code_hash: string; p_user: string };
        Returns: {
          result: string;
          session_id: string;
        }[];
      };
      redeem_seat_move: {
        Args: { p_caller_hash: string; p_code_hash: string; p_new_hash: string; p_session: string };
        Returns: string;
      };
      remove_profile_link: { Args: { p_code_hash: string }; Returns: string };
      rename_account_profile: {
        Args: { p_id: string; p_name: string; p_name_key: string; p_user: string };
        Returns: string;
      };
      renew_profile_link: {
        Args: { p_code_hash: string; p_id: string; p_user: string };
        Returns: string;
      };
      save_profile_link: {
        Args: { p_code_hash: string; p_interests: string[] };
        Returns: {
          outcome: string;
          valid_until: string;
        }[];
      };
      set_account_interests: {
        Args: { p_interests: string[]; p_user: string };
        Returns: undefined;
      };
      set_participant_deck: {
        Args: { p_deck: string[]; p_participant_id: string };
        Returns: boolean;
      };
      stop_profile_link: { Args: { p_id: string; p_user: string }; Returns: string };
      update_account_profile: {
        Args: {
          p_id: string;
          p_interests: string[];
          p_name: string;
          p_name_key: string;
          p_user: string;
        };
        Returns: string;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const;
