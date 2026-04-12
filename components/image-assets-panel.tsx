"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { ImageIcon, Tag, FileText } from "lucide-react"
import { cn } from "@/lib/utils"

interface ImageAsset {
  id: string
  url: string
  filename: string
  tags: string[]
  note: string
  uploadDate: string
}

interface ImageAssetsPanelProps {
  images: ImageAsset[]
  selectedImage: string | null
  onSelectImage: (id: string) => void
}

export function ImageAssetsPanel({ images, selectedImage, onSelectImage }: ImageAssetsPanelProps) {
  const selectedImageData = images.find((img) => img.id === selectedImage)

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center gap-2">
          <ImageIcon className="h-4 w-4 text-primary" />
          <CardTitle className="text-base">Image Assets</CardTitle>
        </div>
        <CardDescription className="text-xs">{images.length} images attached to this order</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Thumbnail Grid */}
        <div className="grid grid-cols-3 gap-2">
          {images.map((image) => (
            <button
              key={image.id}
              onClick={() => onSelectImage(image.id)}
              className={cn(
                "aspect-square rounded-md overflow-hidden border-2 transition-all hover:scale-105",
                selectedImage === image.id
                  ? "border-primary ring-2 ring-primary/20"
                  : "border-border hover:border-primary/50",
              )}
            >
              <img src={image.url || "/placeholder.svg"} alt={image.filename} className="w-full h-full object-cover" />
            </button>
          ))}
        </div>

        {/* Selected Image Preview */}
        {selectedImageData && (
          <div className="space-y-3 pt-3 border-t border-border">
            <div className="rounded-lg overflow-hidden border border-border">
              <img
                src={selectedImageData.url || "/placeholder.svg"}
                alt={selectedImageData.filename}
                className="w-full aspect-video object-cover"
              />
            </div>

            {/* Metadata */}
            <div className="space-y-2">
              <div>
                <div className="text-xs font-medium text-muted-foreground mb-1">Filename</div>
                <div className="text-sm font-mono text-foreground">{selectedImageData.filename}</div>
              </div>

              <div>
                <div className="text-xs font-medium text-muted-foreground mb-1 flex items-center gap-1">
                  <Tag className="h-3 w-3" />
                  Tags
                </div>
                <div className="flex flex-wrap gap-1">
                  {selectedImageData.tags.map((tag, index) => (
                    <Badge key={index} variant="secondary" className="text-xs">
                      {tag}
                    </Badge>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-muted-foreground mb-1 flex items-center gap-1">
                  <FileText className="h-3 w-3" />
                  Note
                </div>
                <p className="text-xs text-foreground leading-relaxed">{selectedImageData.note}</p>
              </div>

              <div className="text-xs text-muted-foreground">Uploaded: {selectedImageData.uploadDate}</div>
            </div>
          </div>
        )}

        {images.length === 0 && (
          <div className="text-center py-8 text-sm text-muted-foreground">No images attached</div>
        )}
      </CardContent>
    </Card>
  )
}
