export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      app_users: {
        Row: {
          all_sites: boolean
          code: string | null
          created_at: string
          email: string
          id: string
          is_active: boolean
          name_th: string
        }
        Insert: {
          all_sites?: boolean
          code?: string | null
          created_at?: string
          email: string
          id: string
          is_active?: boolean
          name_th: string
        }
        Update: {
          all_sites?: boolean
          code?: string | null
          created_at?: string
          email?: string
          id?: string
          is_active?: boolean
          name_th?: string
        }
        Relationships: []
      }
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          after: Json | null
          at: string
          before: Json | null
          entity: string
          entity_id: string | null
          id: number
          reason: string | null
          site_id: string | null
        }
        Insert: {
          action: string
          actor_id?: string | null
          after?: Json | null
          at?: string
          before?: Json | null
          entity: string
          entity_id?: string | null
          id?: never
          reason?: string | null
          site_id?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          after?: Json | null
          at?: string
          before?: Json | null
          entity?: string
          entity_id?: string | null
          id?: never
          reason?: string | null
          site_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_log_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      item_units: {
        Row: {
          created_at: string
          id: string
          item_id: string
          to_base: number
          unit: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          item_id: string
          to_base: number
          unit: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          item_id?: string
          to_base?: number
          unit?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "item_units_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
        ]
      }
      items: {
        Row: {
          base_unit: Database["public"]["Enums"]["base_unit"]
          category: string
          code: string
          created_at: string
          id: string
          is_active: boolean
          lot_policy: Database["public"]["Enums"]["lot_policy"]
          name_th: string
          reorder_point_branch: number
          reorder_point_central: number
          shelf_life_days: number
          storage: Database["public"]["Enums"]["storage_type"]
          updated_at: string
        }
        Insert: {
          base_unit: Database["public"]["Enums"]["base_unit"]
          category: string
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          lot_policy: Database["public"]["Enums"]["lot_policy"]
          name_th: string
          reorder_point_branch?: number
          reorder_point_central?: number
          shelf_life_days: number
          storage: Database["public"]["Enums"]["storage_type"]
          updated_at?: string
        }
        Update: {
          base_unit?: Database["public"]["Enums"]["base_unit"]
          category?: string
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          lot_policy?: Database["public"]["Enums"]["lot_policy"]
          name_th?: string
          reorder_point_branch?: number
          reorder_point_central?: number
          shelf_life_days?: number
          storage?: Database["public"]["Enums"]["storage_type"]
          updated_at?: string
        }
        Relationships: []
      }
      locations: {
        Row: {
          code: string
          created_at: string
          id: string
          is_active: boolean
          name_th: string
          site_id: string
        }
        Insert: {
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          name_th: string
          site_id: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name_th?: string
          site_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "locations_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      sites: {
        Row: {
          code: string
          created_at: string
          id: string
          is_active: boolean
          is_pilot: boolean
          name_th: string
          timezone: string
          type: Database["public"]["Enums"]["site_type"]
        }
        Insert: {
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          is_pilot?: boolean
          name_th: string
          timezone?: string
          type: Database["public"]["Enums"]["site_type"]
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          is_pilot?: boolean
          name_th?: string
          timezone?: string
          type?: Database["public"]["Enums"]["site_type"]
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
        ]
      }
      user_sites: {
        Row: {
          site_id: string
          user_id: string
        }
        Insert: {
          site_id: string
          user_id: string
        }
        Update: {
          site_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_sites_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_sites_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      create_app_user: {
        Args: {
          p_all_sites: boolean
          p_code: string
          p_email: string
          p_name_th: string
          p_reason: string
          p_roles: Database["public"]["Enums"]["app_role"][]
          p_site_ids: string[]
          p_user_id: string
        }
        Returns: undefined
      }
      create_item: {
        Args: {
          p_base_unit: Database["public"]["Enums"]["base_unit"]
          p_category: string
          p_code: string
          p_lot_policy: Database["public"]["Enums"]["lot_policy"]
          p_name_th: string
          p_reorder_point_branch: number
          p_reorder_point_central: number
          p_shelf_life_days: number
          p_storage: Database["public"]["Enums"]["storage_type"]
        }
        Returns: string
      }
      create_location: {
        Args: {
          p_code: string
          p_name_th: string
          p_reason: string
          p_site_id: string
        }
        Returns: string
      }
      create_site: {
        Args: {
          p_code: string
          p_is_pilot: boolean
          p_name_th: string
          p_reason: string
          p_timezone: string
          p_type: Database["public"]["Enums"]["site_type"]
        }
        Returns: string
      }
      delete_item_unit: {
        Args: { p_item_id: string; p_reason?: string; p_unit: string }
        Returns: undefined
      }
      delete_location: {
        Args: { p_location_id: string; p_reason: string }
        Returns: undefined
      }
      delete_site: {
        Args: { p_reason: string; p_site_id: string }
        Returns: undefined
      }
      save_item_unit: {
        Args: {
          p_item_id: string
          p_reason?: string
          p_to_base: number
          p_unit: string
        }
        Returns: string
      }
      to_base: {
        Args: { p_item_id: string; p_qty: number; p_unit: string }
        Returns: number
      }
      update_app_user: {
        Args: {
          p_all_sites: boolean
          p_is_active: boolean
          p_name_th: string
          p_reason: string
          p_roles: Database["public"]["Enums"]["app_role"][]
          p_site_ids: string[]
          p_user_id: string
        }
        Returns: undefined
      }
      update_item: {
        Args: {
          p_category: string
          p_is_active: boolean
          p_item_id: string
          p_lot_policy: Database["public"]["Enums"]["lot_policy"]
          p_name_th: string
          p_reason?: string
          p_reorder_point_branch: number
          p_reorder_point_central: number
          p_shelf_life_days: number
          p_storage: Database["public"]["Enums"]["storage_type"]
        }
        Returns: undefined
      }
      update_location: {
        Args: {
          p_is_active: boolean
          p_location_id: string
          p_name_th: string
          p_reason: string
        }
        Returns: undefined
      }
      update_site: {
        Args: {
          p_is_active: boolean
          p_is_pilot: boolean
          p_name_th: string
          p_reason: string
          p_site_id: string
          p_timezone: string
        }
        Returns: undefined
      }
    }
    Enums: {
      app_role:
        | "admin"
        | "purchasing_manager"
        | "approver"
        | "warehouse_staff"
        | "branch_manager"
        | "branch_staff"
        | "executive"
      base_unit: "g" | "ml" | "pc"
      lot_policy: "FEFO" | "FIFO"
      site_type: "central" | "branch"
      storage_type: "cold" | "frozen" | "dry"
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
      app_role: [
        "admin",
        "purchasing_manager",
        "approver",
        "warehouse_staff",
        "branch_manager",
        "branch_staff",
        "executive",
      ],
      base_unit: ["g", "ml", "pc"],
      lot_policy: ["FEFO", "FIFO"],
      site_type: ["central", "branch"],
      storage_type: ["cold", "frozen", "dry"],
    },
  },
} as const

